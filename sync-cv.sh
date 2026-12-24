#!/bin/sh
# Build the public CV from the private Resumes folder into the site.
# The sources in Resumes keep the school email; the site copy uses the site
# email, so this swaps it in a temporary copy and compiles that.
# Usage: ./sync-cv.sh [resume_name] [output.pdf]   (default: resume_labs cv.pdf)
set -e
here="$(cd "$(dirname "$0")" && pwd)"
name="${1:-resume_labs}"
out="${2:-cv.pdf}"
src="${RESUMES_DIR:-$HOME/Resumes}/$name.tex"
school="ayeung16@stanford.edu"
site="abe@abrahamyeung.com"

[ -f "$src" ] || { echo "no such resume: $src" >&2; exit 1; }
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
sed "s/$school/$site/g" "$src" > "$tmp/cv.tex"
(cd "$tmp" && pdflatex -interaction=nonstopmode -halt-on-error cv.tex >/dev/null \
           && pdflatex -interaction=nonstopmode -halt-on-error cv.tex >/dev/null) \
  || { echo "pdflatex failed for $src" >&2; exit 1; }

# Refuse to publish a copy that still has the school email or a phone number.
text="$(pdftotext "$tmp/cv.pdf" -)"
if printf '%s' "$text" | grep -q "$school"; then
  echo "school email still in the PDF; not copied" >&2; exit 1
fi
if printf '%s' "$text" | grep -Eq '\(?[0-9]{3}\)?[ .-][0-9]{3}[ .-][0-9]{4}'; then
  echo "something that looks like a phone number is in the PDF; not copied" >&2; exit 1
fi
cp -f "$tmp/cv.pdf" "$here/$out" && echo "$out <- $src (email: $site)"
