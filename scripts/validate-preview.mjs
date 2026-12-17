import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const failures = [];
const assert = (condition, message) => { if (!condition) failures.push(message); };

const requiredRoutes = [
  "status", "internet", "internet-router", "internet-wisp", "internet-repeater",
  "lan", "wireless", "clients", "qos", "security", "advanced", "system",
  "admin-account", "admin-security", "admin-sessions", "admin-time", "admin-backup", "admin-maintenance"
];

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
assert(duplicates.length === 0, `Duplicate HTML id(s): ${[...new Set(duplicates)].join(", ")}`);

for (const route of requiredRoutes) {
  assert(html.includes(`id="page-${route}"`), `Missing page section: ${route}`);
}

const navMatch = html.match(/<nav class="nav">([\s\S]*?)<\/nav>/i);
assert(Boolean(navMatch), "Primary navigation block not found");
if (navMatch) {
  const nav = navMatch[1];
  assert(nav.includes('data-page="status"'), "Status menu missing");
  assert(nav.includes('data-page="internet"'), "Internet menu missing");
  assert(!nav.includes('data-page="internet-pppoe-static"'), "PPPoE Static must not be a top-level menu");
  assert(!nav.includes('data-page="internet-pppoe-dynamic"'), "PPPoE Dynamic must not be a top-level menu");
}

const routerStart = html.indexOf('id="page-internet-router"');
const routerEnd = html.indexOf("</section>", routerStart);
const routerPage = routerStart >= 0 ? html.slice(routerStart, routerEnd >= 0 ? routerEnd : routerStart + 12000) : "";
assert(routerPage.includes('<label>Jenis koneksi WAN</label>'), "WAN connection type selector must be present");
assert(routerPage.includes('<optgroup label="PPPoE">'), "PPPoE choices must be grouped inside WAN connection type");
assert(routerPage.includes('<option value="pppoe-dynamic">PPPoE Dinamik</option>'), "PPPoE Dynamic must be an option inside WAN connection type");
assert(routerPage.includes('<option value="pppoe-static">PPPoE Statik</option>'), "PPPoE Static must be an option inside WAN connection type");
assert(!routerPage.includes('data-router-view'), "Separate PPPoE buttons must not appear outside the WAN selector");
assert(!routerPage.includes('router-subpage'), "Separate PPPoE subpages must not exist");
assert(!html.includes('id="page-internet-pppoe-static"'), "PPPoE Static must not be a standalone page");
assert(!html.includes('id="page-internet-pppoe-dynamic"'), "PPPoE Dynamic must not be a standalone page");

assert(html.includes("MODE PRATINJAU"), "Preview-mode banner missing");
assert(!/lease[\s_-]*time|masa sewa/i.test(html), "DHCP lease-time UI/text must remain removed");
assert(html.includes("function showPage"), "Page navigation function missing");
assert(html.includes('data-admin-jump="adminAccount"') && html.includes('id="page-admin-account"'), "Administration account card must open its own page");
assert(html.includes('data-admin-jump="adminSecurity"') && html.includes('id="page-admin-security"'), "Administration security card must open its own page");
assert(html.includes('data-admin-jump="adminSessions"') && html.includes('id="page-admin-sessions"'), "Administration sessions card must open its own page");
assert(/adminSessions:"admin-sessions"/.test(html.match(/const go=\(\)=>showPage\(\(\{([^}]+)\}\)\[a\.dataset\.adminJump\]\)/)?.[1] ?? ""), "Active Sessions card click handler must route to admin-sessions");
assert(!html.includes('document.getElementById(el.dataset.adminJump).scrollIntoView'), "Obsolete scroll-only admin card click handler must be removed");
assert(html.includes('data-admin-jump="adminTime"') && html.includes('id="page-admin-time"'), "Administration time card must open its own page");
assert(html.includes('adminTime:"admin-time"'), "Time navigation must not open the security page");
assert(/adminTime:"admin-time"/.test(html.match(/const go=\(\)=>showPage\(\(\{([^}]+)\}\)\[a\.dataset\.adminJump\]\)/)?.[1] ?? ""), "Waktu & Sistem card click handler must route to admin-time");
assert(html.includes('data-admin-jump="adminBackup"') && html.includes('id="page-admin-backup"'), "Administration backup card must open its own page");
assert(html.includes('data-admin-jump="adminMaintenance"') && html.includes('id="page-admin-maintenance"'), "Administration maintenance card must open its own page");
assert(html.includes("history.pushState"), "Browser history pushState handling missing");
assert(html.includes('addEventListener("popstate",syncRouteFromLocation)'), "Browser Back/Forward handler missing");
assert(html.includes('addEventListener("hashchange",syncRouteFromLocation)'), "Hash navigation handler missing");
assert(html.includes("Dynamic QoS"), "Dynamic QoS preview section missing");
assert(html.includes("qosBusyThreshold") && html.includes("qosIdleThreshold"), "Dynamic QoS busy/idle thresholds missing");
assert(html.includes("wifi2Enabled"), "Optional second SSID preview control missing");
assert(html.includes("lanPreviewSave"), "LAN/DHCP preview save control missing");
assert(html.includes("Parental Controls"), "Security/parental controls preview missing");
assert(html.includes("DHCP Reservation") && html.includes("Port Forwarding"), "Advanced network tools preview missing");
assert(html.includes("Bandwidth Control Bawaan"), "Native bandwidth control section missing");
assert(html.includes("Dynamic QoS JR_NET"), "Separate experimental Dynamic QoS section missing");

// Check that every literal DOM lookup resolves to an element in the HTML.
const literalDomIds = [...html.matchAll(/getElementById\(["']([^"']+)["']\)/g)].map((match) => match[1]);
const missingDomIds = [...new Set(literalDomIds.filter((id) => !ids.includes(id)))];
assert(missingDomIds.length === 0, `JavaScript references missing DOM id(s): ${missingDomIds.join(", ")}`);

// Every declared navigation target must resolve to a page section.
const pageIds = new Set([...html.matchAll(/id="page-([^"]+)"/g)].map((match) => match[1]));
const navTargets = [...html.matchAll(/data-page="([^"]+)"/g)].map((match) => match[1]);
const missingRoutes = [...new Set(navTargets.filter((route) => !pageIds.has(route)))];
assert(missingRoutes.length === 0, `Navigation target(s) without page section: ${missingRoutes.join(", ")}`);

// Router mode selector must drive visibility of DHCP/static/PPPoE fields.
assert(html.includes('addEventListener("change",updateRouterFields)'), "WAN selector change handler missing");
assert(html.includes('v.startsWith("pppoe")'), "PPPoE fields must be controlled by WAN selector");
assert(html.includes('v==="pppoe-static"'), "Static PPPoE IP field condition missing");
assert(html.includes('function updatePppoeDns()'), "PPPoE DNS mode handler missing");

// Public preview must never attempt to contact or modify a real router.
assert(!/\bfetch\s*\(/i.test(html), "Preview must not make network fetch requests");
assert(!/\bXMLHttpRequest\b/i.test(html), "Preview must not use XMLHttpRequest");
assert(!/\bWebSocket\b/i.test(html), "Preview must not open WebSocket connections");
assert(!/\bsendBeacon\s*\(/i.test(html), "Preview must not send background beacons");
assert(!/\bnew\s+EventSource\s*\(/i.test(html), "Preview must not open EventSource connections");
assert(!/action\s*=\s*["'][^"']*(?:192\.168\.|10\.)/i.test(html), "Preview forms must not submit to a router address");

const inlineScripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
  .map((match) => match[1])
  .filter((source) => source.trim().length > 0);
assert(inlineScripts.length > 0, "No inline application script found");
for (let i = 0; i < inlineScripts.length; i++) {
  try { new vm.Script(inlineScripts[i], { filename: `index.html:inline-script-${i + 1}` }); }
  catch (error) { failures.push(`Inline JavaScript syntax error: ${error.message}`); }
}

if (failures.length) {
  console.error("JR_NET OS preview validation FAILED:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`JR_NET OS preview validation PASSED (${requiredRoutes.length} routes, ${ids.length} unique IDs, ${inlineScripts.length} inline script).`);
}
