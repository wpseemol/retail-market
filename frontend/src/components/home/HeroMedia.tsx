import Image from "next/image";

function isRemoteSrc(src: string) {
  return /^https?:\/\//i.test(src) || src.startsWith("/uploads/");
}

/** Decorative background for a hero card. Works in server and client components. */
export function HeroBg({
  src,
  sizes,
  priority,
  eager,
}: {
  src: string;
  sizes: string;
  priority?: boolean;
  /** Load now even when hidden (slider slides), so a slide never pops in after it appears. */
  eager?: boolean;
}) {
  if (isRemoteSrc(src)) {
    return (
      // Remote upload URLs may not be in next.config remotePatterns.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        aria-hidden="true"
        loading={priority || eager ? "eager" : "lazy"}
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
      loading={eager && !priority ? "eager" : undefined}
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
  eager,
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  eager?: boolean;
}) {
  if (isRemoteSrc(src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        loading={priority || eager ? "eager" : "lazy"}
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
      loading={eager && !priority ? "eager" : undefined}
      className="object-contain"
    />
  );
}
