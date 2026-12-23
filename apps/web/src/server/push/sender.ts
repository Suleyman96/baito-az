import "server-only";
import { createExpoSender } from "./expo";

/** The site's sender of push messages. Without EXPO_ACCESS_TOKEN nothing is sent; notifications are still in the app's list. */
export const pushSender = createExpoSender({ accessToken: process.env.EXPO_ACCESS_TOKEN });
