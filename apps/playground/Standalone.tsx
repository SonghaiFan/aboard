import { useState } from "react";
import { CardFolder, CardStack, ExpandableCard, ImageStack, type StackCardSpec, type StackImage } from "@franklin-board/react";

const svg = (a: string, b: string, label: string, w: number, h: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="52%" text-anchor="middle" font-family="Georgia,serif" font-size="${Math.round(h / 6)}" fill="#fff" fill-opacity=".85">${label}</text></svg>`)}`;
const images: StackImage[] = [
  { id: "dusk", src: svg("#315c45", "#9bb59a", "Dusk", 1600, 1000), naturalWidth: 1600, naturalHeight: 1000, title: "Dusk over the water", caption: "Pinch or Ctrl/⌘ + wheel to zoom; double-click to fit." },
  { id: "ember", src: svg("#b4573a", "#e8b48c", "Ember", 1000, 1400), naturalWidth: 1000, naturalHeight: 1400, title: "Ember", caption: "A portrait frame keeps its own aspect ratio." },
  { id: "slate", src: svg("#262924", "#777b73", "Slate", 1400, 1400), naturalWidth: 1400, naturalHeight: 1400, title: "Slate" },
];
const note = (title: string, text: string): StackCardSpec["content"] => <div className="demo-note"><h3>{title}</h3><p>{text}</p></div>;
const notes: StackCardSpec[] = [
  { id: "n1", width: 190, height: 150, content: note("A quiet detail.", "Cards keep their own React state in every layout.") },
  { id: "n2", width: 190, height: 150, content: note("Worth keeping.", "The same spring settles every card.") },
  { id: "n3", width: 190, height: 150, content: note("Fan and refold.", "Open the folder; the lid tilts and the cards unfold.") },
];
export function StandaloneExample() {
  const [stackOpen, setStackOpen] = useState(false);
  const stackCards: StackCardSpec[] = notes.map(card => ({ ...card, id: `s-${card.id}`, width: 210, height: 160 }));
  return <section id="standalone" className="workspace standalone-example"><div className="workspace-heading"><span>04 — STANDALONE COMPONENTS</span><span role="status">No board. Same motion.</span></div>
    <div className="standalone-grid">
      <figure><ExpandableCard width={280} height={396} label="A thought, still forming">
        <h2>A thought, still forming.</h2><p>Click the card. It opens from where it sits into a full reading page on the same spring the board uses.</p>
        <p>The page is typeset once and projected at both sizes, so nothing reflows while it flies. Scroll to read; Escape or the close button returns it.</p>
        <p>Long documents grow past the window and scroll while the surrounding page stays put.</p><p>Every paragraph here is ordinary React children.</p></ExpandableCard><figcaption>ExpandableCard · document</figcaption></figure>
      <figure><ExpandableCard variant="image" width={320} height={200} image={images[0]} label="Dusk over the water" extras={<><strong>{images[0].title}</strong>{images[0].caption}</>}>
        <img src={images[0].src} alt="Dusk" draggable={false} /></ExpandableCard><figcaption>ExpandableCard · image</figcaption></figure>
      <figure><ImageStack images={images} size={230} /><figcaption>ImageStack · open, then open a photo</figcaption></figure>
      <figure><CardStack cards={stackCards} open={stackOpen} onOpenChange={setStackOpen} label="Notes stack" /><figcaption>CardStack · controlled ({stackOpen ? "open" : "closed"})</figcaption></figure>
      <figure><CardFolder title="Small discoveries" cards={notes} /><figcaption>CardFolder</figcaption></figure>
      <figure><CardFolder title="Folder of photos" cards={images.map((image, index) => {
        const w = Math.round(image.naturalWidth * Math.min(170 / image.naturalWidth, 170 / image.naturalHeight)), h = Math.round(image.naturalHeight * Math.min(170 / image.naturalWidth, 170 / image.naturalHeight));
        return { id: `f${index}`, width: w, height: h, content: <ExpandableCard variant="image" width={w} height={h} image={image} label={image.title}><img src={image.src} alt={image.title} draggable={false} /></ExpandableCard> };
      })} /><figcaption>CardFolder · ExpandableCard inside</figcaption></figure>
    </div></section>;
}
