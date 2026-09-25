#!/usr/bin/env node
/**
 * Generate the VAPID keypair that identifies this deployment to push services.
 *
 *   node scripts/generate-vapid.mjs
 *
 * Run once per deployment and paste the output into .env. Generating on the
 * machine that will use them means the private key is never transported, the
 * same reasoning applied to the database password on the VPS.
 *
 * Rotating the keypair invalidates every existing subscription: the push
 * service checks that a message is signed by the key the browser subscribed
 * with. Every member of staff would have to turn notifications on again, so
 * this is a thing to do once and then leave alone.
 */
import webpush from "web-push";

const { publicKey, privateKey } = webpush.generateVAPIDKeys();

console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log("VAPID_SUBJECT=mailto:admin@hicom.com.my");
