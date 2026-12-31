# Famfare | The Family Table

Use horizontal-primary on light surfaces and horizontal-reverse on dark surfaces. The reverse version uses a mint tabletop for contrast. Use stacked artwork in narrow spaces and the symbol alone below 120 px of available width. Leave at least one seat depth of clear space around each logo. Keep yellow at the top. Use black or white artwork for one-color printing.

## Color and type

The wordmark uses outlined Bricolage Grotesque ExtraBold with adjusted spacing. Pair it with Figtree for body copy. The SVG files require no installed fonts.

| Use | Hex |
|---|---|
| Wordmark | #12352B |
| Table | #0E5A43 |
| Mint tile | #CDE6DA |
| Warm white | #FAF9F5 |
| Top | #FFCF32 |
| Right | #FF8FAE |
| Bottom | #55CC90 |
| Left | #50B7F4 |

## Web setup

Copy Web contents into the public root. If the app already has a manifest, merge the icons array. The supplied manifest assumes launch at / and uses relative icon paths.

```html
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#0E5A43">
```

The favicon has a smaller tabletop to keep the gaps visible. Maskable icons keep all four seats inside the central safe circle. Leave app icon corners square for platform masking. Use Social/share.png for link previews and Social/profile for avatars. Use Famfare as the accessible name when the logo stands alone.
