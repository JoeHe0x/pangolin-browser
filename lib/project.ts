/** Last segment of a folder path, for showing a project by name (works for both / and \ paths). */
export const folderName = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
