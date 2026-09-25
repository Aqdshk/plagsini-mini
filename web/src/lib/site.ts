/**
 * Where this deployment is.
 *
 * One constant rather than the same words typed into five screens. The site
 * was called Glenmarie in five files and wrong in all five at once, which is
 * exactly the failure a repeated string invites.
 *
 * Not an environment variable: there is one site, the name appears in rendered
 * text rather than in configuration, and a value that can differ per
 * deployment is a value that can disagree with the printed QR codes.
 */

/** Full legal-ish name, for headings and reports. */
export const SITE_NAME = "HICOM-Teck See";

/** Where it is, for the line under the brand. */
export const SITE_PLACE = "Tanjong Malim";
