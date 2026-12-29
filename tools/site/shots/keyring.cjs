// The pictures are taken on a Linux with no keyring, where the app warns that passwords last
// only until it closes and counts that notice in the status bar. A person's machine keeps them:
// the main process is told it has a keyring before it asks. Loaded with `electron -r`, over the
// throwaway data of a scene.
const { safeStorage } = require('electron');

if (process.platform === 'linux') {
    safeStorage.getSelectedStorageBackend = () => 'gnome_libsecret';
}
