import Image, { type ImageProps } from "next/image";

/** next/image wrapper: SVG placeholders bypass the optimizer. */
export default function ProductImage({ src, alt, ...rest }: ImageProps & { src: string }) {
  return (
    <Image
      src={src || "/images/products/placeholder.svg"}
      alt={alt}
      unoptimized={typeof src === "string" && src.endsWith(".svg")}
      {...rest}
    />
  );
}
