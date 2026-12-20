export default function Image({
  src,
  alt = '',
  fill,
  priority,
  quality,
  placeholder,
  blurDataURL,
  unoptimized,
  style,
  className = '',
  ...rest
}) {
  const fillStyle = fill
    ? { position: 'absolute', inset: 0, width: '100%', height: '100%', ...style }
    : style;

  return (
    <img
      src={typeof src === 'object' && src?.src ? src.src : src}
      alt={alt}
      className={className}
      style={fillStyle}
      loading={priority ? 'eager' : rest.loading}
      {...rest}
    />
  );
}
