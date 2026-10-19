import { useMemo, type ReactNode } from "react";
import { CardStack, type CardStackProps, type StackCardSpec } from "./CardStack.js";
import { ExpandableCard } from "./ExpandableCard.js";

export interface StackImage { id?: string; src: string; title?: string; alt?: string; naturalWidth: number; naturalHeight: number; caption?: ReactNode }
export interface ImageStackProps extends Omit<CardStackProps, "cards"> {
  images: readonly StackImage[];
  /** Longest preview edge in CSS pixels. Default 240. */
  size?: number;
}
/** A stack of photos. Open the pile, then open any photo into its zoomable full view. */
export function ImageStack({ images, size = 240, ...stack }: ImageStackProps) {
  const cards = useMemo<StackCardSpec[]>(() => images.map((image, index) => {
    const fit = Math.min(size / image.naturalWidth, size / image.naturalHeight), width = Math.round(image.naturalWidth * fit), height = Math.round(image.naturalHeight * fit);
    return { id: image.id ?? String(index), width, height, content:
      <ExpandableCard variant="image" width={width} height={height} image={image} label={image.title ?? `Image ${index + 1}`}
        extras={image.caption || image.title ? <>{image.title ? <strong>{image.title}</strong> : null}{image.caption}</> : undefined}>
        <img src={image.src} alt={image.alt ?? image.title ?? ""} draggable={false} />
      </ExpandableCard> };
  }), [images, size]);
  return <CardStack label="Image stack" {...stack} cards={cards} />;
}
