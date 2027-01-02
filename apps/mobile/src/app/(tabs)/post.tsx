import { Redirect } from "expo-router";

/** The tab's button opens the form above the tabs (see _layout); this is for links */
export default function PostTab() {
  return <Redirect href="/my-job/new" />;
}
