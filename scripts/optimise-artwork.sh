#!/usr/bin/env bash
# Build delivery sizes from the original WebPs. Run after replacing artwork.
set -eu
cd "$(dirname "$0")/../assets/images"
mkdir -p web/covers
for path in covers/*.webp; do
  magick "$path" -resize '480x720>' -strip -quality 80 "web/$path"
done
for path in card-{destiny,foundations,library,person}.webp; do
  magick "${path%.webp}-large.webp" -resize '480x>' -strip -quality 78 "web/${path%.webp}-small.webp"
  magick "${path%.webp}-large.webp" -resize '960x>' -strip -quality 81 "web/$path"
done
magick celestial-realm-mobile.webp -resize '760x>' -strip -quality 79 web/celestial-realm-mobile.webp
magick celestial-realm.webp -strip -quality 82 web/celestial-realm.webp
