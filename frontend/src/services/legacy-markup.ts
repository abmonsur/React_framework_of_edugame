export function prepareLegacyBody(html: string) {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  parsed.body.querySelectorAll("script").forEach(script => script.remove());
  parsed.body.querySelectorAll<HTMLElement>("[src]").forEach(element => {
    const value = element.getAttribute("src");
    if (value && !/^(?:[a-z]+:|\/|#)/i.test(value)) element.setAttribute("src", `/legacy/${value.replace(/^\.\//, "")}`);
  });
  return { markup: parsed.body.innerHTML, classes: parsed.body.className };
}
