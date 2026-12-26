"use server";

import { isHomeChoice, setHomeChoice } from "./home-choice";

/** The visitor's choice on the home page: field `choice`. The new cookie makes Next.js draw the page anew. */
export async function chooseHome(formData: FormData) {
  const choice = formData.get("choice");
  if (isHomeChoice(choice)) await setHomeChoice(choice);
}
