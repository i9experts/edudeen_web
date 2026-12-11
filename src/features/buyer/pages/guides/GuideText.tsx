import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Only links to Edudeen's own pages ("/..."); anything else is shown as plain text (same rule as the API). */
const internal = (href: string) => (/^\/(?!\/)[A-Za-z0-9\-._~/?#=&%]*$/.test(href.trim()) ? href.trim() : null);

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let i = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={`${key}-${i++}`} className="font-semibold text-carbon">{m[1]}</strong>);
    else {
      const path = internal(m[3]);
      out.push(path ? <Link key={`${key}-${i++}`} to={path} className="text-brand-orange underline underline-offset-2">{m[2]}</Link> : m[2]);
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Renders guide "markdown-lite": paragraphs, "- " bullets, **bold**, internal links. Never HTML. */
export function GuideText({ body }: { body: string }) {
  const blocks = body.split(/\n\s*\n/).map(b => b.split('\n').map(l => l.trim()).filter(Boolean)).filter(b => b.length);
  return (
    <>
      {blocks.map((lines, bi) => lines.every(l => /^[-*•]\s+/.test(l)) ? (
        <ul key={bi} className="list-disc ps-5 my-3 space-y-1.5">
          {lines.map((l, li) => <li key={li}>{inline(l.replace(/^[-*•]\s+/, ''), `${bi}-${li}`)}</li>)}
        </ul>
      ) : (
        <p key={bi} className="my-3"><Fragment>{inline(lines.join(' '), String(bi))}</Fragment></p>
      ))}
    </>
  );
}
