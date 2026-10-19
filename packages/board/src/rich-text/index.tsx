import { TextCard, ImageCard, type TextData } from "../react/Cards.js";
import type { ImageData } from "../media/images.js";
import type { ItemComponentProps } from "../react/Board.js";
import { RichText } from "./RichText.js";
export { RichText } from "./RichText.js";
export function RichTextCard({ item }: ItemComponentProps<TextData>) { return <TextCard item={item} bodyComponent={RichText} />; }
export function RichImageCard({ item }: ItemComponentProps<ImageData>) { return <ImageCard item={item} captionComponent={RichText} />; }
