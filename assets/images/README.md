# assets/images

This dashboard uses CSS-drawn placeholder boxes (see `.hotel-cover`,
`.coming-soon__illustration` in `css/components.css`) instead of shipping
static placeholder image files, so there is nothing to swap out here by
default — it keeps the app at zero image requests until real photography
is wired up.

Drop real assets in this folder (e.g. `hotel-fallback.jpg`,
`logo-mark.png`) and reference them with a relative path such as
`assets/images/hotel-fallback.jpg` from the module that needs them.
