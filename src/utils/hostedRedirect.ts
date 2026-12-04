/** Builds and submits a form so the browser lands on a JazzCash / Easypaisa hosted payment page. */
export function submitHostedRedirect(r: { method: 'GET' | 'POST'; url: string; fields: Record<string, string> }) {
  const form = document.createElement('form');
  form.method = r.method;
  form.action = r.url;
  for (const [name, value] of Object.entries(r.fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}
