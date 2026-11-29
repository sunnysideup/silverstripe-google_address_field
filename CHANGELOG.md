# Changelog

## [Unreleased] — from b7ede42 to c3a801e (2026-11-29)

### Added
- A new address lookup script that uses Google's current Places autocomplete component, since the older widget is no longer available to new Google customers (from 1 March 2025) and no longer gets fixes. It falls back to the legacy widget if the new one is unavailable.
- The original Silverstripe input stays in the page (visually hidden) so the field name, value and form validation keep working.
- Existing or default addresses are now looked up with Google's Geocoder rather than the deprecated autocomplete/places services.
- Country restriction, place-type filtering and optional location bias (from the device's location) are supported in the new script.
- The script logs a warning and shows the address fields if the Google library or Places library fails to load.

### Changed
- The Google Maps script is now loaded asynchronously, with `loading=async` and a callback that starts the address fields once the library is ready. This replaces the previous approach of delaying the JS.
- The module's JS requirements are now included with the `async` attribute.
- The Google Maps URL no longer has a stray empty parameter (`?&libraries=places` became `?libraries=places`).
- Small internal PHP tidy-ups, with no intended behaviour change. These cover the country-code check and the right-title length check.
- `composer.json` was reformatted (2-space indentation). Its content is unchanged.

### Fixed
- Pressing Enter in the address lookup box no longer submits the form (new script).
- Hidden address fields are now shown before the form is submitted, so validation does not block users.

### Dependencies
- No changes to composer packages were recorded in the diff. Earlier commits in the range mention aligning sunnysideup dependencies with Silverstripe 5, but no lock or requirement changes are visible.

### ⚠️ Review carefully
- The new script, `GoogleAddressFieldNew.js`, is added, but the diff does not change the `field_js_location` config default. Check which script your site actually loads.
- The PHP change now always passes `callback=kickstartGoogleAddressField` in the Maps URL. A site that uses the old script, or has its own initialisation, must define or tolerate this global callback. Otherwise the fields may not initialise.
- Marking the Google script `async` changes load order, so any custom code that expects `google` to exist at page load could break.
- The new autocomplete component and the Geocoder require the "Places API (New)" and the Geocoding API to be enabled for your Google API key. Billing or usage may be affected.
- The new autocomplete component replaces the visible input. Custom CSS or JS that targets the original input may need updating.
- The commit list mentions an upgrade to Silverstripe 5, but `composer.json` still requires `^4.0 || ^5.0`.


To save time and speed up development, we do not maintain a change log.

Please see commit log on github for changes or contact Sunny Side Up for more information.
