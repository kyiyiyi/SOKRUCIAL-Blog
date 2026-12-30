import defaults from "./pages.js";

const GAMES = [["sims-1", "The Sims"], ["sims-2", "The Sims 2"], ["sims-3", "The Sims 3"], ["sims-4", "The Sims 4"]];
const TOPICS = [["favorite-mods", "Favorite Mods"], ["save-file-diaries", "Save File Diaries"], ["sims", "Sims"], ["tutorials", "Tutorials"]];
const SITE = "https://sokrucial.com";
const DESCRIPTION = "SoKrucial Sims: save file diaries, world building, tutorials and downloads for The Sims games, by Kyla.";
const PAGES = { about: "About", faqs: "FAQs", privacy: "Privacy Policy" };
const PER_PAGE = 8;
const MAX_UPLOAD = 90 * 1024 * 1024;
const IMAGE_TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "post";
const safeUrl = (u) => (/^(https:\/\/|\/files\/)/.test(u) ? u : "");

/* Simple formatting: blank line = paragraph, ## heading, **bold**, *italic*, [text](https://link) */
function format(text) {
  const inline = (s) => esc(s)
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  return String(text).replace(/\r/g, "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
    .map((b) => (b.startsWith("## ") ? `<h2>${inline(b.slice(3))}</h2>` : `<p>${inline(b).replace(/\n/g, "<br>")}</p>`)).join("\n");
}

/* ---------- storage: one JSON file in R2 ---------- */
async function load(env) {
  const obj = await env.BUCKET.get("data.json");
  return obj ? { data: await obj.json(), etag: obj.etag } : { data: { posts: [], pages: {} }, etag: null };
}
async function save(env, change) {
  for (let i = 0; i < 3; i++) {
    const { data, etag } = await load(env);
    change(data);
    const onlyIf = etag ? { etagMatches: etag } : undefined;
    if (await env.BUCKET.put("data.json", JSON.stringify(data), { onlyIf })) return;
  }
  throw new Error("Could not save. Please try again.");
}
async function upload(env, file, imageOnly = false) {
  const name = file.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
  if (imageOnly && !IMAGE_TYPES[name.split(".").pop().toLowerCase()]) throw new Error("Pictures must be PNG, JPG, GIF or WEBP.");
  const key = `files/${crypto.randomUUID()}/${name}`;
  await env.BUCKET.put(key, file);
  return "/" + key;
}

/* ---------- page shell ---------- */
function respond(body, status = 200, extra = {}) {
  return new Response(body, { status, headers: {
    "content-type": "text/html; charset=utf-8",
    "content-security-policy": "default-src 'self'; img-src 'self' https:; style-src 'self'; frame-ancestors 'none'; form-action 'self'",
    "x-content-type-options": "nosniff", "referrer-policy": "same-origin", ...extra } });
}
function layout(title, path, main, posts = [], status = 200, seo = {}) {
  const fullTitle = path === "/" ? "SoKrucial Sims | A Sims blog" : `${title} | SoKrucial Sims`;
  const description = esc(seo.description || DESCRIPTION);
  const canonical = esc(SITE + path);
  const image = esc(seo.image ? SITE + seo.image : SITE + "/logo.png");
  const hidden = status !== 200 || path === "/admin" || path === "/search";
  const head = `<meta name="description" content="${description}">
${hidden ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
<meta property="og:type" content="${seo.image !== undefined ? "article" : "website"}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image}">`;
  const link = (href, label) => `<a href="${href}"${path === href ? ' aria-current="page"' : ""}>${label}</a>`;
  const games = GAMES.map(([g, name]) => `<li>${link(`/category/${g}`, name)}<ul class="sub-menu">${TOPICS.map(([t, l]) => `<li>${link(`/category/${g}/${t}`, l)}</li>`).join("")}</ul></li>`).join("");
  const recent = posts.slice(0, 4).map((p) => `<li><a href="/post/${p.slug}">${esc(p.title)}</a></li>`).join("");
  return respond(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
${head}
<link rel="stylesheet" href="/style.css"></head><body><div class="wrap">
<header><a class="logo" href="/"><img src="/logo.png" alt="SoKrucial Sims"></a>
<nav class="nav" aria-label="Main"><ul><li>${link("/", "Home")}</li><li>${link("/about", "About")}</li><li>${link("/faqs", "FAQs")}</li>${games}</ul></nav></header>
<div class="layout"><main>${main}</main>
<aside class="box side"><img src="/avatar.png" alt="Illustrated portrait of Kyla with a green plumbob">
<h2>Sul Sul!</h2><p>Welcome to Sokrucial Sims!</p>
<p>My name is Kyla. I've been playing <em>The Sims</em> series since 2002 - and blogging about it since 2012.</p>
<p>On this blog, you will find save file diaries, world building, tutorials, and more for all Sims games.</p>
<form class="search-form" action="/search"><input class="search-field" name="q" aria-label="Search" placeholder="Search"> <button class="search-submit">Search</button></form>
${recent ? `<h3>Recent Posts</h3><ul>${recent}</ul>` : ""}</aside></div>
<footer>&copy; ${new Date().getFullYear()} SoKrucial Sims. A fan blog, not affiliated with or endorsed by Electronic Arts. <a href="/privacy">Privacy Policy</a></footer></div></body></html>`, status);
}
const sectionName = (s) => { const [g, t] = s.split("/"); return `${GAMES.find((x) => x[0] === g)?.[1] ?? ""}${t ? " · " + (TOPICS.find((x) => x[0] === t)?.[1] ?? "") : ""}`; };
const meta = (p) => `<p class="meta">${esc(p.date)} · <a href="/category/${p.section}">${sectionName(p.section)}</a></p>`;
const cover = (p) => (p.cover ? `<img class="cover" src="${esc(p.cover)}" alt="">` : "");
function listing(title, path, matches, all, page, extra = "") {
  const shown = matches.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const cards = shown.map((p) => `<article class="box"><h2><a href="/post/${p.slug}">${esc(p.title)}</a></h2>${meta(p)}${cover(p)}
<p>${esc(p.body.replace(/[#*]/g, "").slice(0, 180))}${p.body.length > 180 ? "…" : ""}</p><a class="button" href="/post/${p.slug}">Read more</a></article>`).join("");
  const nav = `<p class="pagination">${page > 1 ? `<a href="${path}?page=${page - 1}">← Newer</a>` : ""}${matches.length > page * PER_PAGE ? `<a href="${path}?page=${page + 1}">Older →</a>` : ""}</p>`;
  return layout(title, path, `<div class="box"><h1>${esc(title)}</h1>${extra}</div>${cards || '<div class="box"><p>Nothing here yet. Check back soon!</p></div>'}${nav}`, all);
}

/* ---------- sign in ---------- */
async function sign(env, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.ADMIN_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const same = (a, b) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
async function signedIn(request, env) {
  const m = /(?:^|;\s*)session=(\d+)\.([0-9a-f]+)/.exec(request.headers.get("cookie") || "");
  return !!m && Number(m[1]) > Date.now() && same(m[2], await sign(env, m[1]));
}
const redirect = (to, cookie) => new Response(null, { status: 303, headers: { location: to, ...(cookie && { "set-cookie": cookie }) } });
const cookie = (v, age) => `session=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const adminPage = (main, status) => layout("Admin", "/admin", `<div class="box">${main}</div>`, [], status);

/* ---------- admin ---------- */
function postForm(p = {}) {
  const options = GAMES.flatMap(([g]) => TOPICS.map(([t]) => `${g}/${t}`)).map((s) => `<option value="${s}"${p.section === s ? " selected" : ""}>${sectionName(s)}</option>`).join("");
  const keep = (field, label) => (p[field] ? `<label><input type="checkbox" name="remove_${field}">Remove current ${label}</label>` : "");
  return `<h1>${p.id ? "Edit post" : "New post"}</h1>
<form class="admin" method="post" action="/admin/post" enctype="multipart/form-data"><input type="hidden" name="id" value="${p.id || ""}">
<label>Title</label><input name="title" required value="${esc(p.title)}">
<label>Section</label><select name="section">${options}</select>
<label>Post (blank line between paragraphs; ## heading; **bold**; *italic*; [text](https://link))</label><textarea name="body" rows="14" required>${esc(p.body)}</textarea>
<label>Cover picture</label><input type="file" name="cover" accept="image/png,image/jpeg,image/gif,image/webp">${keep("cover", "cover")}
<label>More pictures (shown under the post)</label><input type="file" name="images" multiple accept="image/png,image/jpeg,image/gif,image/webp">${keep("images", "extra pictures")}
<label>Download file, such as a .zip (all uploads together must be under 90 MB)</label><input type="file" name="download">${keep("download", "download")}
<label>Or a download link (Patreon, etc.)</label><input name="link" type="url" placeholder="https://" value="${esc(p.link)}">
<label><input type="checkbox" name="draft"${p.draft ? " checked" : ""}>Save as draft (hidden from visitors)</label>
<button class="button">Save</button></form>`;
}
async function admin(request, env, url) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) return adminPage("<h1>Almost there</h1><p>Add a secret named ADMIN_PASSWORD (12 or more characters) in your Worker's settings.</p>", 503);
  const post = request.method === "POST";
  if (post && request.headers.get("origin") !== url.origin) return new Response("Forbidden", { status: 403 });
  if (url.pathname === "/admin/login" && post) {
    const tried = String((await request.formData()).get("password") || "");
    if (same(await sign(env, tried), await sign(env, env.ADMIN_PASSWORD))) {
      const exp = String(Date.now() + 7 * 864e5);
      return redirect("/admin", cookie(`${exp}.${await sign(env, exp)}`, 604800));
    }
    await new Promise((r) => setTimeout(r, 1500));
    return adminPage('<p>Wrong password.</p><a class="button" href="/admin">Try again</a>', 401);
  }
  if (!(await signedIn(request, env))) return adminPage('<h1>Sign in</h1><form class="admin" method="post" action="/admin/login"><label>Password</label><input type="password" name="password" required><button class="button">Sign in</button></form>');

  if (post) {
    if (Number(request.headers.get("content-length")) > MAX_UPLOAD) return adminPage("<p>Those uploads are over 90 MB. Go back and use a download link for the large file.</p>", 413);
    const form = await request.formData();
    const text = (k) => String(form.get(k) || "").trim();
    const files = (k) => form.getAll(k).filter((f) => typeof f === "object" && f.size > 0);
    if (url.pathname === "/admin/logout") return redirect("/", cookie("", 0));
    if (url.pathname === "/admin/page") {
      const name = Object.hasOwn(PAGES, text("name")) ? text("name") : "about";
      await save(env, (d) => { d.pages[name] = text("body"); });
      return redirect("/" + name);
    }
    if (url.pathname === "/admin/delete") {
      await save(env, (d) => { d.posts = d.posts.filter((p) => p.id !== text("id")); });
      return redirect("/admin");
    }
    if (url.pathname === "/admin/post") {
      const added = {};
      if (files("cover")[0]) added.cover = await upload(env, files("cover")[0], true);
      if (files("download")[0]) { added.download = await upload(env, files("download")[0]); }
      const images = [];
      for (const f of files("images")) images.push(await upload(env, f, true));
      const id = text("id") || crypto.randomUUID();
      let slug;
      await save(env, (d) => {
        let p = d.posts.find((x) => x.id === id);
        if (!p) {
          let s = slugify(text("title"));
          if (d.posts.some((x) => x.slug === s)) s += "-" + id.slice(0, 4);
          p = { id, slug: s, date: new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", dateStyle: "long" }), images: [] };
          d.posts.unshift(p);
        }
        for (const k of ["cover", "download"]) if (form.get("remove_" + k)) delete p[k];
        if (form.get("remove_images")) p.images = [];
        Object.assign(p, added, { title: text("title"), section: text("section"), body: text("body"), link: safeUrl(text("link")), draft: !!form.get("draft"), images: [...p.images, ...images] });
        slug = p.slug;
      });
      return redirect("/post/" + slug);
    }
    return new Response("Not found", { status: 404 });
  }

  const { data } = await load(env);
  if (url.pathname === "/admin/edit") {
    const p = data.posts.find((x) => x.id === url.searchParams.get("id"));
    return p ? adminPage(postForm(p)) : redirect("/admin");
  }
  if (url.pathname === "/admin/page") {
    const wanted = url.searchParams.get("name");
    const name = Object.hasOwn(PAGES, wanted) ? wanted : "about";
    return adminPage(`<h1>Edit ${PAGES[name]}</h1><form class="admin" method="post" action="/admin/page"><input type="hidden" name="name" value="${name}"><textarea name="body" rows="24">${esc(data.pages[name] ?? defaults[name])}</textarea><button class="button">Save</button></form>`);
  }
  const rows = data.posts.map((p) => `<li><a href="/admin/edit?id=${p.id}">${esc(p.title)}</a>${p.draft ? " (draft)" : ""}
<form method="post" action="/admin/delete"><input type="hidden" name="id" value="${p.id}"><label><input type="checkbox" required> Yes, delete</label> <button>Delete</button></form></li>`).join("");
  return layout("Admin", "/admin", `<div class="box">${postForm()}</div><div class="box"><h2>Your posts</h2><ul>${rows || "<li>None yet</li>"}</ul>
<p><a href="/admin/page?name=about">Edit About</a> · <a href="/admin/page?name=faqs">Edit FAQs</a> · <a href="/admin/page?name=privacy">Edit Privacy Policy</a></p>
<form method="post" action="/admin/logout"><button class="button">Sign out</button></form></div>`, data.posts.filter((p) => !p.draft));
}

/* ---------- uploaded files ---------- */
async function serveFile(env, path) {
  let key;
  try { key = decodeURIComponent(path.slice(1)); } catch { return new Response("Not found", { status: 404 }); }
  const obj = await env.BUCKET.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  const name = key.split("/").pop();
  const image = IMAGE_TYPES[name.split(".").pop().toLowerCase()];
  return new Response(obj.body, { headers: {
    "content-type": image || "application/octet-stream",
    "content-disposition": image ? "inline" : `attachment; filename="${name}"`,
    "x-content-type-options": "nosniff", "cache-control": "public, max-age=31536000" } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    try {
      if (path.startsWith("/files/")) return await serveFile(env, path);
      if (path === "/admin" || path.startsWith("/admin/")) return await admin(request, env, url);
      const { data } = await load(env);
      const posts = data.posts.filter((p) => !p.draft);
      const page = Math.max(1, parseInt(url.searchParams.get("page")) || 1);
      if (path === "/") return listing("Homepage", "/", posts, posts, page);
      if (path === "/robots.txt") {
        return new Response(`User-agent: *\nDisallow: /admin\n\nSitemap: ${SITE}/sitemap.xml\n`, { headers: { "content-type": "text/plain" } });
      }
      if (path === "/sitemap.xml") {
        const sections = [...new Set(posts.flatMap((p) => [p.section.split("/")[0], p.section]))].map((x) => `/category/${x}`);
        const urls = ["/", "/about", "/faqs", "/privacy", ...sections, ...posts.map((p) => `/post/${p.slug}`)];
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(SITE + u)}</loc></url>`).join("")}</urlset>`, { headers: { "content-type": "application/xml" } });
      }
      const name = path.slice(1);
      if (Object.hasOwn(PAGES, name)) {
        const title = PAGES[name];
        return layout(title, path, `<article class="box"><h1>${title}</h1>${format(data.pages[name] ?? defaults[name])}</article>`, posts);
      }
      if (path === "/search") {
        const q = (url.searchParams.get("q") || "").toLowerCase();
        return listing("Search results", path, posts.filter((p) => (p.title + " " + p.body).toLowerCase().includes(q)).slice(0, PER_PAGE), posts, 1);
      }
      const cat = path.match(/^\/category\/(sims-[1-4])(?:\/([a-z-]+))?$/);
      if (cat && (!cat[2] || TOPICS.some((t) => t[0] === cat[2]))) {
        const section = cat[2] ? `${cat[1]}/${cat[2]}` : cat[1];
        const topics = cat[2] ? "" : `<p>Topics:</p><ul class="topics">${TOPICS.map(([t, l]) => `<li><a href="/category/${cat[1]}/${t}">${l}</a></li>`).join("")}</ul>`;
        return listing(sectionName(section), path, posts.filter((p) => p.section === section || p.section.startsWith(section + "/")), posts, page, topics);
      }
      if (path.startsWith("/post/")) {
        const slug = path.slice(6);
        const p = data.posts.find((x) => x.slug === slug);
        if (p && (!p.draft || (env.ADMIN_PASSWORD && (await signedIn(request, env))))) {
          const download = p.download ? `<p><a class="button" href="${esc(p.download)}">Download ${esc(p.download.split("/").pop())}</a></p>` : "";
          const link = p.link ? `<p><a class="button" href="${esc(p.link)}">Get the download</a></p>` : "";
          return layout(p.title, path, `<article class="box"><h1>${esc(p.title)}</h1>${meta(p)}${cover(p)}${format(p.body)}${p.images.map((i) => `<p><img src="${esc(i)}" alt=""></p>`).join("")}${download}${link}</article>`, posts, 200, {
            description: p.body.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[#*]/g, "").replace(/\s+/g, " ").trim().slice(0, 155),
            image: p.cover || null });
        }
      }
      return layout("Not found", path, '<div class="box"><h1>Page not found</h1></div>', posts, 404);
    } catch (err) {
      console.error(err);
      return layout("Something went wrong", path, `<div class="box"><h1>Something went wrong</h1><p>${esc(err.message)}</p></div>`, [], 500);
    }
  },
};
