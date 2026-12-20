// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 Jire

// Loads (or reloads) the installed SnapAssist extension into the running
// GNOME Shell without logging out. Not part of the extension itself; it is
// only run by `snapassist reload` or by hand. install.sh puts it in
// ~/.local/share/snapassist-tools/. To run it by hand, in Looking Glass
// (Alt+F2, type "lg", Enter):
//
//   eval(new TextDecoder().decode(imports.gi.GLib.file_get_contents(imports.gi.GLib.get_user_data_dir() + '/snapassist-tools/hot-load.js')[1]))
//
// GJS caches ES modules by URL, so reloading in place would keep running the
// old code. Instead this copies the installed extension to a fresh folder
// under $XDG_RUNTIME_DIR (cleared at logout) and loads it from there. The
// next real login loads the normal installed copy as usual.
(() => {
    const {Gio, GLib} = imports.gi;
    const uuid = 'snapassist@oscaragredav';
    const PER_USER = 2;
    const mgr = Main.extensionManager;
    if (!GLib.file_test(GLib.build_filenamev([GLib.get_user_data_dir(), 'gnome-shell', 'extensions', uuid, 'metadata.json']), GLib.FileTest.EXISTS))
        return `${uuid} is not installed in the user extensions folder`;

    const src = Gio.File.new_for_path(GLib.build_filenamev(
        [GLib.get_user_data_dir(), 'gnome-shell', 'extensions', uuid]));
    const dest = Gio.File.new_for_path(GLib.build_filenamev(
        [GLib.get_user_runtime_dir(), 'snapassist-hot', String(GLib.get_real_time()), uuid]));

    const copyDir = (from, to) => {
        to.make_directory_with_parents(null);
        const children = from.enumerate_children('standard::name,standard::type', 0, null);
        let info;
        while ((info = children.next_file(null))) {
            const name = info.get_name();
            if (info.get_file_type() === Gio.FileType.DIRECTORY)
                copyDir(from.get_child(name), to.get_child(name));
            else if (info.get_file_type() === Gio.FileType.REGULAR)
                from.get_child(name).copy(to.get_child(name), Gio.FileCopyFlags.OVERWRITE, null, null);
        }
    };
    copyDir(src, dest);

    (async () => {
        try {
            if (mgr.lookup(uuid))
                await mgr.unloadExtension(mgr.lookup(uuid));
            // Shell refuses to load a code change after an unload; we sidestep
            // the module cache with the fresh folder, so lift that guard.
            mgr._unloadedExtensions?.delete(uuid);
            const ext = mgr.createExtensionObject(uuid, dest, PER_USER);
            await mgr.loadExtension(ext);
            const err = mgr.lookup(uuid)?.error;
            Main.notify('SnapAssist',
                err ? `Failed to load: ${err}` : `Loaded (state ${mgr.lookup(uuid)?.state}).`);
        } catch (e) {
            logError(e, `[${uuid}] hot-load`);
            Main.notify('SnapAssist', `Failed to load: ${e.message}`);
        }
    })();

    return `loading ${uuid} from ${dest.get_path()}`;
})();
