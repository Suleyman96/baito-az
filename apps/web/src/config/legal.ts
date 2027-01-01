// Details of the site's operator for the Privacy Policy and Terms of Use. Fill these in before launch:
// an empty value is shown on the pages as a highlighted "to be filled in" placeholder, never invented.
export const legal = {
  /**
   * Version of the two documents, stored with each new account's consent (User.termsVersion).
   * Change it (e.g. to the new date) whenever the texts change in substance.
   */
  version: "2027-01-01-2",
  /** Date the current texts take effect, shown at the top of both pages (YYYY-MM-DD) */
  effectiveDate: "2027-01-01",
  operator: {
    /** Full name of the person who runs the site */
    name: "Suleyman Hajilov",
    /** Town and country */
    address: "Zaqatala, Azərbaycan",
    /** Email for privacy and data requests */
    email: "info@baito.work",
  },
  /** Where the site and its database are hosted (provider and country) */
  hosting: "Vercel və Neon şirkətləri (serverlər Frankfurtda, Almaniyada)",
  /** How many days a request about personal data is answered within */
  responseDays: "30",
  /** How long database backups keep data, including deleted accounts (e.g. «30 gün») */
  backupRetention: "ən çox 30 gün",
} as const;
