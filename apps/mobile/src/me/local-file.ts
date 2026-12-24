/** A file chosen on the phone, ready to be sent */
export type LocalFile = {
  name: string;
  mimeType: string;
  size: number;
  /** Where the phone keeps the copy it made for the app */
  uri: string;
  /** In a browser: the file itself */
  file?: Blob;
};
