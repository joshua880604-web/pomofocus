"use strict";

(() => {
  const trigger = document.querySelector("[data-share-page]");
  if (!trigger) return;

  const url = document.querySelector('link[rel="canonical"]').href;
  const title = document.querySelector('meta[property="og:title"]')?.content ?? document.title;
  const dialog = document.createElement("dialog");
  dialog.id = "share-dialog";
  dialog.className = "dialog share-dialog";
  dialog.setAttribute("aria-labelledby", "share-heading");
  dialog.innerHTML = `
    <div class="dialog-header">
      <h2 id="share-heading">Share this timer</h2>
      <button type="button" class="outline-button" data-share-close>Close</button>
    </div>
    <div class="share-platforms" role="group" aria-label="Share to social media">
      <a class="outline-button" data-share-x aria-label="Share on X" target="_blank" rel="noopener noreferrer">X</a>
      <a class="outline-button" data-share-whatsapp aria-label="Share on WhatsApp" target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <a class="outline-button" data-share-facebook aria-label="Share on Facebook" target="_blank" rel="noopener noreferrer">Facebook</a>
    </div>
    <label class="share-label" for="share-page-url">Page link</label>
    <div class="share-copy-row">
      <input type="url" id="share-page-url" readonly>
      <button type="button" class="outline-button" data-share-copy>Copy link</button>
    </div>
    <button type="button" class="outline-button share-native" data-share-native hidden>More sharing options</button>
    <p class="share-feedback" role="status"></p>
  `;
  const container = trigger.closest("[data-fullscreen-timer]") ?? document.body;
  container.append(dialog);

  dialog.querySelector("[data-share-x]").href = `https://twitter.com/intent/tweet?${new URLSearchParams({ text: title, url })}`;
  dialog.querySelector("[data-share-whatsapp]").href = `https://api.whatsapp.com/send?${new URLSearchParams({ text: `${title}\n${url}` })}`;
  dialog.querySelector("[data-share-facebook]").href = `https://www.facebook.com/sharer/sharer.php?${new URLSearchParams({ u: url })}`;

  const link = dialog.querySelector("#share-page-url");
  const feedback = dialog.querySelector(".share-feedback");
  const native = dialog.querySelector("[data-share-native]");
  link.value = url;
  native.hidden = typeof navigator.share !== "function";

  trigger.addEventListener("click", () => {
    feedback.textContent = "";
    dialog.showModal();
  });
  dialog.querySelector("[data-share-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => trigger.focus({ preventScroll: true }));
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") event.stopPropagation();
  });

  dialog.querySelector("[data-share-copy]").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = "Link copied.";
    } catch {
      link.focus();
      link.select();
      feedback.textContent = "Copy the selected link.";
    }
  });
  native.addEventListener("click", async () => {
    try {
      await navigator.share({ title, url });
      dialog.close();
    } catch (error) {
      if (error.name !== "AbortError") feedback.textContent = "Choose a social platform above or copy the link.";
    }
  });
  trigger.hidden = false;
})();
