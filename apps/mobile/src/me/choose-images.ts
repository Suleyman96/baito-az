import { MAX_IMAGE_BYTES, type FieldErrorKey } from "@baito/contracts";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync, type ImagePickerAsset } from "expo-image-picker";

import type { LocalFile } from "./local-file";
import { forgetFile, readFile } from "./send-file";

type ImageUse = {
  /** The longer side in pixels; larger photos are made smaller */
  longest: number;
  /** One square image, which the user can crop */
  square?: boolean;
  /** How many can be chosen at once */
  most?: number;
};

export type ChosenImages = { files: LocalFile[]; problem: FieldErrorKey | null };

/**
 * Written anew as a JPEG, also when it was one: the server does not take the iPhone's HEIC, a photo of a modern phone
 * is too large, and the place where it was taken does not leave the phone.
 */
async function prepareImage({ uri, width, height }: ImagePickerAsset, longest: number): Promise<LocalFile> {
  try {
    const image = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > longest) image.resize(width > height ? { width: longest } : { height: longest });
    const saved = await (await image.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    // The original's name can tell something about its owner, and nobody needs it
    return { name: "photo.jpg", mimeType: "image/jpeg", uri: saved.uri, ...(await readFile(saved.uri)) };
  } finally {
    forgetFile({ uri });
  }
}

/** Opens the phone's own photo chooser, which shows the app only what is chosen. null: the user closed it */
export async function chooseImages({ longest, square = false, most = 1 }: ImageUse): Promise<ChosenImages | null> {
  const { assets } = await launchImageLibraryAsync({
    mediaTypes: ["images"],
    exif: false,
    allowsEditing: square,
    aspect: square ? [1, 1] : undefined,
    allowsMultipleSelection: most > 1,
    selectionLimit: most,
  });
  if (!assets) return null;

  const files: LocalFile[] = [];
  // Android versions without the system's chooser do not keep to the limit
  let problem: FieldErrorKey | null = assets.length > most ? "imagesTooMany" : null;
  for (const asset of assets.slice(0, most)) {
    const file = await prepareImage(asset, longest).catch(() => null);
    if (!file) problem = "imageType";
    else if (file.size > MAX_IMAGE_BYTES) {
      problem = "imageTooLarge";
      forgetFile(file);
    } else files.push(file);
  }
  return { files, problem };
}
