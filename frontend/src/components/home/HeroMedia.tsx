import Image from "next/image";

function isRemoteSrc(src: string) {
  return /^https?:\/\//i.test(src) || src.startsWith("/uploads/");
}

/** Decorative background for a hero card. Works in server and client components. */
export function HeroBg({
  src,
  sizes,
  priority,
}: {
  src: string;
  sizes: string;
  priority?: boolean;
}) {
  if (isRemoteSrc(src)) {
    return (
      // Remote upload URLs may not be in next.config remotePatterns.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        aria-hidden="true"
        loading={priority ? "eager" : "lazy"}
        className="absolute inset-0 size-full object-cover"
      />
    );
  }
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes={sizes}
      priority={priority}
      className="object-cover"
      aria-hidden="true"
    />
  );
}

/** Product cut-out for a hero card. Works in server and client components. */
export function HeroProduct({
  src,
  alt,
  sizes,
  priority,
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
}) {
  if (isRemoteSrc(src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        className="absolute inset-0 size-full object-contain"
      />
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className="object-contain"
    />
  );
}
