/** Runs in <head>: Chrome offers its question "Install this app?" once, often before React has started. See AddToPhone */
export const INSTALL_SCRIPT = `addEventListener("beforeinstallprompt",function(e){window.installQuestion=e})`;
