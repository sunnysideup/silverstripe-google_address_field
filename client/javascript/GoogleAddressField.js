/**
 * This JS comes with the GoogleAddressField Field.
 *
 * It allows the user to find their address using the Google Places API.
 *
 * 2025 update
 * -----------
 * `google.maps.places.Autocomplete` is no longer available to new customers
 * (as of 1 March 2025) and no longer receives fixes. This file now prefers
 * `google.maps.places.PlaceAutocompleteElement` and only falls back to the
 * legacy widget when the new one is unavailable (older API loads, older keys).
 *
 * The visible input becomes the `<gmp-place-autocomplete>` element; the
 * original Silverstripe input is kept in the DOM (hidden) so that the field
 * name, value and validation hooks all keep working as before.
 *
 * @see https://developers.google.com/maps/documentation/javascript/place-autocomplete-new
 * @see https://developers.google.com/maps/documentation/javascript/places-migration-overview
 */

window.kickstartGoogleAddressField = function () {
  jQuery('input.text.googleaddress').each(function (i, el) {
    GoogleAddressFieldInstatiator.init(jQuery(el))
  })
}

var GoogleAddressFieldInstatiator = {
  init: function (elements) {
    elements.each(function () {
      if (jQuery(this).attr('data-instantiated') === 'done') {
        return
      }
      var options = jQuery(this).data()
      options['name'] = jQuery(this).attr('name')
      jQuery(this).attr('data-instantiated', 'done')
      var field = new GoogleAddressField(options['name'])
      for (var key in options) {
        if (!Object.prototype.hasOwnProperty.call(options, key)) {
          continue
        }
        var value = options[key]
        if (key === 'relatedfields') {
          value = String(value).replace(/&quot;/g, '"')
          value = JSON.parse(value)
        }
        if (value === 'false') {
          value = false
        }
        if (value === 'true') {
          value = true
        }
        field.setVar(key, value)
      }
      field.init()
    })
  },
  attachInCMS: function () {
    if (typeof jQuery.entwine !== 'undefined') {
      jQuery.entwine(function (jQuery) {
        jQuery('input.text.googleaddress').entwine({
          onmatch: function () {
            GoogleAddressFieldInstatiator.init(jQuery(this))
          }
        })
      })
    }
  }
}

var GoogleAddressField = function (fieldName) {
  var geocodingFieldVars = {
    /**
     * @type Boolean
     */
    debug: false,

    /**
     * the default address for this form field (if any)...
     * @type String
     */
    defaultAddress: '',

    /**
     * name of the html field (e.g. MyInputField)
     * @type String
     */
    fieldName: fieldName,

    /**
     * the original Silverstripe input (kept for value / name / validation).
     * @type jQueryObject
     */
    entryField: null,

    /**
     * div holding the input
     * @type jQueryObject
     */
    entryFieldHolder: null,

    /**
     * Right Label
     * @type jQueryObject
     */
    entryFieldRightLabel: null,

    /**
     * Left Label
     * @type jQueryObject
     */
    entryFieldLeftLabel: null,

    /**
     * should we use the sensor on mobile phones to help?
     * @type Boolean
     */
    useSensor: false,

    /**
     * the new google.maps.places.PlaceAutocompleteElement (preferred)
     * @type HTMLElement|null
     */
    autocompleteElement: null,

    /**
     * legacy google.maps.places.Autocomplete (fallback only)
     * @type Object|null
     */
    autocomplete: null,

    /**
     * true when the modern PlaceAutocompleteElement is in use
     * @type Boolean
     */
    usingNewApi: false,

    /**
     * based on format FormField: [GeocodingAddressType: format]
     *  Address1: {'subpremise': 'short_name', 'street_number': 'short_name', 'route': 'long_name'},
     *  Address2: {'locality': 'long_name'},
     *  City: {'administrative_area_level_1': 'short_name'},
     *  Country: {'country': 'long_name'},
     *  PostcalCode: {'postal_code': 'short_name'}
     *
     * @type JSON
     */
    relatedFields: {},

    /**
     * @type boolean
     */
    alwaysShowFields: true,

    /**
     * optional whitelist of google place types.
     * empty array = allow everything.
     * @type Array
     */
    allowedTypes: [],

    /**
     * @type String
     */
    findNewAddressText: '',

    /**
     * @type String
     */
    errorMessageMoreSpecific: '',

    /**
     * @type String
     */
    selectedOptionNotAllowed: '',

    /**
     * @type String
     */
    errorMessageAddressNotFound: '',

    /**
     * when the Coding field has text...
     * @type string
     */
    hasTextClass: 'hasText',

    /**
     * @type string
     */
    useMeClass: 'useMe',

    /**
     * @type string
     */
    selectedClass: 'selected',

    /**
     * @type string
     */
    bypassSelector: 'a.bypassGoogleGeocoding',

    /**
     * @type string
     */
    returnSelector: 'a.returnGoogleGeocoding',

    /**
     * @type string
     */
    viewGoogleMapLinkSelector: 'a.viewGoogleMapLink',

    /**
     * @type string
     */
    classForUncompletedField: 'holder-required',

    /**
     * @type string
     */
    byPassClass: 'field-is-hidden',

    /**
     * @type string
     */
    googleStaticMapLink: '',

    /**
     * default width of static image
     * @type Int
     */
    defaultWidthOfStaticImage: 300,

    /**
     * default height of static image
     * @type Int
     */
    defaultHeightOfStaticImage: 300,

    /**
     * @type string
     */
    urlForViewGoogleMapLink: 'https://maps.google.com/maps/search/',

    /**
     * @type string
     */
    linkLabelToViewMap: 'View Map',

    /**
     * percentage of fields that need to be completed.
     * @float
     */
    percentageToBeCompleted: 0.25,

    /**
     * Table 3 place type (e.g. address, geocode, establishment, (cities))
     * @type {String}
     */
    typeToBeReturned: 'address',

    /**
     * Restrict search to country / countries. Comma separated ISO-3166 codes.
     * @type String
     */
    restrictToCountryCode: '',

    /**
     * guards against the same selection being handled twice
     * (older builds fire gmp-placeselect, newer ones fire gmp-select)
     * @type Number
     */
    lastSelectionAt: 0,

    /**
     * this method sets up all the listeners and the basic state.
     */
    init: function () {
      if (typeof google === 'undefined' || typeof google.maps === 'undefined') {
        console.warn(
          'GoogleAddressField: the Google Maps library is not loaded.'
        )
        jQuery('.field.googleaddress').hide()
        geocodingFieldVars.alwaysShowFields = true
        return
      }

      if (typeof GoogleAddressFieldStatics !== 'undefined') {
        for (var key in GoogleAddressFieldStatics) {
          if (
            Object.prototype.hasOwnProperty.call(GoogleAddressFieldStatics, key)
          ) {
            geocodingFieldVars[key] = GoogleAddressFieldStatics[key]
          }
        }
      }

      geocodingFieldVars.entryField = jQuery(
        'input[name="' + geocodingFieldVars.fieldName + '"]'
      )
      if (!geocodingFieldVars.entryField.length) {
        return
      }
      geocodingFieldVars.entryFieldHolder =
        geocodingFieldVars.entryField.closest('div.field')
      geocodingFieldVars.entryFieldRightLabel =
        geocodingFieldVars.entryFieldHolder.find('label.right')
      geocodingFieldVars.entryFieldLeftLabel =
        geocodingFieldVars.entryFieldHolder.find('label.left')

      geocodingFieldVars.hideFields()
      geocodingFieldVars.setResults('no')
      geocodingFieldVars.updateEntryFieldStatus()

      geocodingFieldVars.addBypassListeners()

      if (geocodingFieldVars.alreadyHasValues()) {
        if (!geocodingFieldVars.entryFieldHolder.is(':hidden')) {
          geocodingFieldVars.showFields()
          geocodingFieldVars.entryFieldLeftLabel.text(
            geocodingFieldVars.findNewAddressText
          )
        }
      }

      geocodingFieldVars.entryFieldHolder
        .find(geocodingFieldVars.viewGoogleMapLinkSelector)
        .attr('target', '_googleMap')

      // validation: never submit with the detail fields hidden
      geocodingFieldVars.entryField
        .closest('form')
        .on('click', 'input[type=submit], button[type=submit]', function () {
          geocodingFieldVars.showFields()
        })

      geocodingFieldVars
        .loadPlacesLibrary()
        .then(function (placesLibrary) {
          var lib = placesLibrary || google.maps.places
          if (lib && typeof lib.PlaceAutocompleteElement === 'function') {
            geocodingFieldVars.setUpPlaceAutocompleteElement(lib)
          } else if (lib && typeof lib.Autocomplete === 'function') {
            geocodingFieldVars.setUpLegacyAutocomplete(lib)
          } else {
            console.warn(
              'GoogleAddressField: no Places autocomplete available.'
            )
            geocodingFieldVars.alwaysShowFields = true
            geocodingFieldVars.showFields()
            return
          }
          geocodingFieldVars.prefillFromExistingValue()
        })
        .catch(function (e) {
          console.warn(
            'GoogleAddressField: could not load the Places library.',
            e
          )
          geocodingFieldVars.alwaysShowFields = true
          geocodingFieldVars.showFields()
        })
    },

    /**
     * @return Promise
     */
    loadPlacesLibrary: function () {
      if (typeof google.maps.importLibrary === 'function') {
        return google.maps.importLibrary('places')
      }
      return Promise.resolve(google.maps.places)
    },

    /* ------------------------------------------------------------------ */
    /* modern: PlaceAutocompleteElement                                    */
    /* ------------------------------------------------------------------ */

    setUpPlaceAutocompleteElement: function (lib) {
      geocodingFieldVars.injectStyles()

      var options = {}
      if (geocodingFieldVars.typeToBeReturned) {
        options.includedPrimaryTypes = [geocodingFieldVars.typeToBeReturned]
      }
      var regionCodes = geocodingFieldVars.getRegionCodes()
      if (regionCodes.length) {
        options.includedRegionCodes = regionCodes
      }

      var element
      try {
        element = new lib.PlaceAutocompleteElement(options)
      } catch (e) {
        // an unsupported includedPrimaryTypes value throws - retry unrestricted
        if (geocodingFieldVars.debug) {
          console.debug(
            'GoogleAddressField: retrying without includedPrimaryTypes',
            e
          )
        }
        delete options.includedPrimaryTypes
        element = new lib.PlaceAutocompleteElement(options)
      }

      geocodingFieldVars.usingNewApi = true
      geocodingFieldVars.autocompleteElement = element

      var id = geocodingFieldVars.entryField.attr('id')
      if (id) {
        element.id = id + '_PlaceAutocomplete'
      }
      element.setAttribute('class', 'googleaddress-autocomplete')

      // keep the original input for the form post, but out of sight / out of tab order
      geocodingFieldVars.entryField
        .addClass('googleaddress-original-input')
        .attr('tabindex', '-1')
        .attr('aria-hidden', 'true')
        .removeAttr('required')
      geocodingFieldVars.entryField.after(element)

      geocodingFieldVars.copyLabelAndPlaceholder()

      var handleSelect = function (event) {
        geocodingFieldVars.handlePlaceSelection(event)
      }
      element.addEventListener('gmp-select', handleSelect)
      element.addEventListener('gmp-placeselect', handleSelect)
      element.addEventListener('gmp-error', function (event) {
        console.warn('GoogleAddressField: place request failed.', event)
      })

      // "input" is a composed event, so it crosses the shadow boundary.
      element.addEventListener('input', function (event) {
        var source =
          (event.composedPath && event.composedPath()[0]) || event.target
        if (source && typeof source.value === 'string') {
          geocodingFieldVars.entryField.val(source.value)
        }
        geocodingFieldVars.onEntryFieldInput()
      })
      element.addEventListener('focusin', function () {
        geocodingFieldVars.onEntryFieldFocusIn()
      })
      element.addEventListener('focusout', function () {
        geocodingFieldVars.onEntryFieldFocusOut()
      })
      element.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          // never submit the form from the lookup box
          event.preventDefault()
        }
      })
    },

    /**
     * @param Event event - gmp-select or gmp-placeselect
     */
    handlePlaceSelection: function (event) {
      var now = Date.now()
      if (now - geocodingFieldVars.lastSelectionAt < 250) {
        return
      }
      geocodingFieldVars.lastSelectionAt = now

      var detail = event.detail || event
      var place = detail.place || null
      var prediction = detail.placePrediction || null
      if (!place && prediction && typeof prediction.toPlace === 'function') {
        place = prediction.toPlace()
      }
      if (!place) {
        return
      }

      place
        .fetchFields({
          fields: ['addressComponents', 'formattedAddress', 'types', 'location']
        })
        .then(function (response) {
          var resolved = (response && response.place) || place
          geocodingFieldVars.fillInAddress(
            geocodingFieldVars.normalisePlace(resolved)
          )
        })
        .catch(function (e) {
          console.warn('GoogleAddressField: could not fetch place details.', e)
          geocodingFieldVars.entryField.val(
            geocodingFieldVars.errorMessageAddressNotFound
          )
        })
    },

    /**
     * converts a Place (new API, camelCase) into the legacy shape used below.
     *
     * @param Object place
     * @return Object
     */
    normalisePlace: function (place) {
      if (!place || place.address_components) {
        return place
      }
      var normalised = {
        formatted_address: place.formattedAddress || '',
        types: place.types || [],
        address_components: []
      }
      var components = place.addressComponents || []
      for (var i = 0; i < components.length; i++) {
        var component = components[i]
        normalised.address_components.push({
          long_name: component.longText || component.long_name || '',
          short_name: component.shortText || component.short_name || '',
          types: component.types || []
        })
      }
      return normalised
    },

    /**
     * @return Array
     */
    getRegionCodes: function () {
      var raw = geocodingFieldVars.restrictToCountryCode
      if (!raw) {
        return []
      }
      if (Array.isArray(raw)) {
        return raw
      }
      return String(raw)
        .split(',')
        .map(function (code) {
          return code.trim().toLowerCase()
        })
        .filter(function (code) {
          return code.length > 0
        })
    },

    /**
     * the inner <input> lives inside the element (light or shadow DOM
     * depending on the release), so look in both.
     *
     * @return HTMLInputElement|null
     */
    getVisibleInput: function () {
      if (!geocodingFieldVars.usingNewApi) {
        return geocodingFieldVars.entryField.get(0) || null
      }
      var element = geocodingFieldVars.autocompleteElement
      if (!element) {
        return null
      }
      return (
        element.querySelector('input') ||
        (element.shadowRoot ? element.shadowRoot.querySelector('input') : null)
      )
    },

    /**
     * @param String value
     */
    setVisibleInputValue: function (value) {
      geocodingFieldVars.entryField.val(value)
      if (!geocodingFieldVars.usingNewApi) {
        return
      }
      var input = geocodingFieldVars.getVisibleInput()
      if (input) {
        input.value = value
      } else if (geocodingFieldVars.autocompleteElement) {
        try {
          geocodingFieldVars.autocompleteElement.value = value
        } catch (e) {
          /* not settable in this release - ignore */
        }
      }
    },

    /**
     * @param Boolean required
     */
    setVisibleInputRequired: function (required) {
      var input = geocodingFieldVars.getVisibleInput()
      if (!input) {
        return
      }
      if (required) {
        input.setAttribute('required', 'required')
      } else {
        input.removeAttribute('required')
      }
    },

    /**
     * carry the placeholder and label association across to the new element.
     */
    copyLabelAndPlaceholder: function () {
      var attempts = 0
      var apply = function () {
        var input = geocodingFieldVars.getVisibleInput()
        if (!input) {
          if (attempts++ < 20) {
            window.setTimeout(apply, 100)
          }
          return
        }
        var placeholder = geocodingFieldVars.entryField.attr('placeholder')
        if (placeholder) {
          input.setAttribute('placeholder', placeholder)
        }
        var id = geocodingFieldVars.entryField.attr('id')
        var label = id
          ? geocodingFieldVars.entryFieldHolder.find('label[for="' + id + '"]')
          : null
        if (label && label.length && input.id) {
          label.attr('for', input.id)
        }
      }
      apply()
    },

    /**
     * one small stylesheet, added once per page.
     */
    injectStyles: function () {
      if (document.getElementById('googleaddressfield-styles')) {
        return
      }
      var style = document.createElement('style')
      style.id = 'googleaddressfield-styles'
      style.textContent = [
        'input.googleaddress-original-input{position:absolute!important;width:1px;height:1px;',
        'padding:0;margin:-1px;border:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);',
        'white-space:nowrap;}',
        '.googleaddress-autocomplete{display:block;width:100%;}'
      ].join('')
      document.head.appendChild(style)
    },

    /* ------------------------------------------------------------------ */
    /* legacy fallback: google.maps.places.Autocomplete                    */
    /* ------------------------------------------------------------------ */

    setUpLegacyAutocomplete: function (lib) {
      console.warn(
        'GoogleAddressField: falling back to the deprecated google.maps.places.Autocomplete.'
      )
      geocodingFieldVars.usingNewApi = false

      var config = { types: [geocodingFieldVars.typeToBeReturned] }
      var regionCodes = geocodingFieldVars.getRegionCodes()
      if (regionCodes.length) {
        config.componentRestrictions = { country: regionCodes }
      }
      var input = geocodingFieldVars.entryField.get(0)
      geocodingFieldVars.autocomplete = new lib.Autocomplete(input, config)

      google.maps.event.addListener(
        geocodingFieldVars.autocomplete,
        'place_changed',
        function () {
          geocodingFieldVars.fillInAddress(
            geocodingFieldVars.normalisePlace(
              geocodingFieldVars.autocomplete.getPlace()
            )
          )
        }
      )

      geocodingFieldVars.entryField
        .on('focusin', function () {
          geocodingFieldVars.onEntryFieldFocusIn()
        })
        .on('focusout', function () {
          geocodingFieldVars.onEntryFieldFocusOut()
        })
        .on('keypress', function (e) {
          if (e.which === 13) {
            return false
          }
        })
        .on('input propertychange paste', function () {
          geocodingFieldVars.onEntryFieldInput()
        })
    },

    /* ------------------------------------------------------------------ */
    /* shared behaviour                                                    */
    /* ------------------------------------------------------------------ */

    onEntryFieldFocusIn: function () {
      geocodingFieldVars.hideFields()
      if (geocodingFieldVars.useSensor && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(function (position) {
          geocodingFieldVars.applyLocationBias(
            position.coords.latitude,
            position.coords.longitude
          )
        })
      }
      geocodingFieldVars.updateEntryFieldStatus()
    },

    onEntryFieldFocusOut: function () {
      if (geocodingFieldVars.hasResults()) {
        geocodingFieldVars.showFields()
      }
      geocodingFieldVars.updateEntryFieldStatus()
    },

    onEntryFieldInput: function () {
      if (geocodingFieldVars.hasResults()) {
        geocodingFieldVars.clearFields()
        geocodingFieldVars.setResults('no')
      }
      geocodingFieldVars.updateEntryFieldStatus()
    },

    /**
     * @param Float lat
     * @param Float lng
     */
    applyLocationBias: function (lat, lng) {
      if (geocodingFieldVars.usingNewApi) {
        if (geocodingFieldVars.autocompleteElement) {
          geocodingFieldVars.autocompleteElement.locationBias = {
            center: { lat: lat, lng: lng },
            radius: 20000
          }
        }
        return
      }
      if (geocodingFieldVars.autocomplete) {
        var point = new google.maps.LatLng(lat, lng)
        geocodingFieldVars.autocomplete.setBounds(
          new google.maps.LatLngBounds(point, point)
        )
      }
    },

    addBypassListeners: function () {
      geocodingFieldVars.entryFieldHolder.on(
        'click',
        geocodingFieldVars.bypassSelector,
        function (e) {
          e.preventDefault()
          geocodingFieldVars.showFields()
          geocodingFieldVars.entryFieldHolder.addClass(
            geocodingFieldVars.byPassClass
          )
          return false
        }
      )
      jQuery(geocodingFieldVars.returnSelector).on('click', function (e) {
        e.preventDefault()
        geocodingFieldVars.hideFields()
        geocodingFieldVars.entryFieldHolder.removeClass(
          geocodingFieldVars.byPassClass
        )
        return false
      })
    },

    /**
     * If the field already holds an address (saved record, or a configured
     * default), resolve it through the Geocoder. This replaces the deprecated
     * AutocompleteService / PlacesService round trip.
     */
    prefillFromExistingValue: function () {
      var existing = jQuery.trim(geocodingFieldVars.entryField.val() || '')
      var address = existing
      if (
        typeof geocodingFieldVars.defaultAddress === 'string' &&
        geocodingFieldVars.defaultAddress.length > 0
      ) {
        address = geocodingFieldVars.defaultAddress
      }
      if (!address) {
        return
      }
      geocodingFieldVars.setVisibleInputValue(address)
      geocodingFieldVars.geocodeAddress(address)
    },

    /**
     * @param String address
     */
    geocodeAddress: function (address) {
      if (typeof google.maps.Geocoder !== 'function') {
        return
      }
      var geocoder = new google.maps.Geocoder()
      geocoder.geocode({ address: address }, function (results, status) {
        if (status === 'OK' && results && results.length > 0) {
          geocodingFieldVars.fillInAddress(
            geocodingFieldVars.normalisePlace(results[0])
          )
        } else if (geocodingFieldVars.debug) {
          console.debug('GoogleAddressField: geocoder returned ' + status)
        }
      })
    },

    /**
     * @param Object place - in the legacy shape (see normalisePlace)
     */
    fillInAddress: function (place) {
      geocodingFieldVars.setResults('no')
      if (geocodingFieldVars.debug) {
        console.log(place)
      }
      if (typeof place === 'undefined' || place === null) {
        return
      }

      var addressComponents = place.address_components || place.types
      var placeIsSpecificEnough = typeof addressComponents !== 'undefined'
      var mapLink = geocodingFieldVars.entryFieldHolder.find(
        geocodingFieldVars.viewGoogleMapLinkSelector
      )

      if (!placeIsSpecificEnough) {
        geocodingFieldVars.setVisibleInputValue(
          geocodingFieldVars.errorMessageMoreSpecific
        )
        mapLink
          .attr('href', geocodingFieldVars.urlForViewGoogleMapLink)
          .html('')
        geocodingFieldVars.updateEntryFieldStatus()
        return
      }

      var escapedAddress = encodeURIComponent(place.formatted_address || '')
      mapLink.attr(
        'href',
        geocodingFieldVars.urlForViewGoogleMapLink + escapedAddress
      )
      var staticMapImageLink =
        geocodingFieldVars.getStaticMapImage(escapedAddress)
      if (staticMapImageLink) {
        mapLink.html(
          '<div class="static-image-holder"><img src="' +
            staticMapImageLink +
            '" alt="Google Map" /></div>'
        )
      } else {
        mapLink.html(geocodingFieldVars.linkLabelToViewMap)
      }

      if (!place.address_components) {
        geocodingFieldVars.setVisibleInputValue(
          geocodingFieldVars.errorMessageAddressNotFound
        )
        geocodingFieldVars.updateEntryFieldStatus()
        return
      }

      place.address_components.push({
        long_name: place.formatted_address,
        short_name: place.formatted_address,
        types: ['formatted_address']
      })

      for (var formField in geocodingFieldVars.relatedFields) {
        if (
          !Object.prototype.hasOwnProperty.call(
            geocodingFieldVars.relatedFields,
            formField
          )
        ) {
          continue
        }
        var previousValues = []
        var fieldToSet = geocodingFieldVars.getRelatedField(formField)
        if (!fieldToSet.length) {
          if (geocodingFieldVars.debug) {
            console.debug(
              'E ----- could not find form field named: ' + formField
            )
          }
          continue
        }
        fieldToSet.show().val('')
        if (geocodingFieldVars.debug) {
          console.debug('- checking form field: ' + formField)
        }

        for (var j = 0; j < place.address_components.length; j++) {
          var component = place.address_components[j]
          for (var k = 0; k < component.types.length; k++) {
            var googleType = component.types[k]

            // keep the street number the user actually typed
            if (googleType === 'street_number') {
              var inputStreetNumber =
                geocodingFieldVars.getStreetNumberFromInput()
              if (inputStreetNumber) {
                component.long_name = inputStreetNumber
                component.short_name = inputStreetNumber
              }
            }

            var mapping = geocodingFieldVars.relatedFields[formField]
            for (var fieldType in mapping) {
              if (!Object.prototype.hasOwnProperty.call(mapping, fieldType)) {
                continue
              }
              if (fieldType !== googleType) {
                continue
              }
              var googleVariable = mapping[fieldType]
              var value = component[googleVariable]
              if (typeof value !== 'string' || value === '') {
                continue
              }
              if (jQuery.inArray(value, previousValues) !== -1) {
                if (geocodingFieldVars.debug) {
                  console.debug('- ----- data already used: ' + value)
                }
                continue
              }
              previousValues.push(value)
              if (geocodingFieldVars.debug) {
                console.debug(
                  '- ***** setting: ' +
                    formField +
                    ' to ' +
                    value +
                    ' (' +
                    googleVariable +
                    ')'
                )
              }
              value = value.trim()
              if (googleType === 'subpremise') {
                value = value + '/'
              }
              if (fieldToSet.is('input') || fieldToSet.is('textarea')) {
                value = (fieldToSet.val() || '') + ' ' + value
              }
              if (
                fieldToSet.is('select') &&
                !geocodingFieldVars.selectHasOption(fieldToSet, value.trim())
              ) {
                var label = geocodingFieldVars.getLabelTextFor(fieldToSet)
                window.alert(
                  geocodingFieldVars.selectedOptionNotAllowed +
                    ' ' +
                    label +
                    '.'
                )
              }
              fieldToSet.val(value.trim())
              geocodingFieldVars.setResults('yes')
            }
          }
        }
      }

      geocodingFieldVars.entryFieldLeftLabel.text(
        geocodingFieldVars.findNewAddressText
      )
      geocodingFieldVars.setVisibleInputValue('')

      geocodingFieldVars.updateEntryFieldStatus()
      if (geocodingFieldVars.hasResults()) {
        geocodingFieldVars.showFields()
        if (
          Array.isArray(geocodingFieldVars.allowedTypes) &&
          geocodingFieldVars.allowedTypes.length > 0 &&
          Array.isArray(place.types) &&
          !geocodingFieldVars.containsAll(
            geocodingFieldVars.allowedTypes,
            place.types
          )
        ) {
          // make sure the fields stay visible after any alert()
          window.setTimeout(function () {
            geocodingFieldVars.showFields()
          }, 0)
        }
      }
    },

    /**
     * @param String formField
     * @return jQueryObject
     */
    getRelatedField: function (formField) {
      return jQuery(
        "input[name='" +
          formField +
          "'],select[name='" +
          formField +
          "'],textarea[name='" +
          formField +
          "']"
      )
    },

    /**
     * @param jQueryObject select
     * @param String value
     * @return Boolean
     */
    selectHasOption: function (select, value) {
      var match = false
      select.find('option').each(function () {
        if (jQuery(this).val() === value) {
          match = true
        }
      })
      return match
    },

    /**
     * @param jQueryObject field
     * @return String
     */
    getLabelTextFor: function (field) {
      var id = field.attr('id')
      if (!id) {
        return ''
      }
      return jQuery('label[for="' + id + '"]').text()
    },

    /**
     * @param Array haystack
     * @param Array needles
     * @return Boolean
     */
    containsAll: function (haystack, needles) {
      return needles.every(function (item) {
        return haystack.indexOf(item) !== -1
      })
    },

    /**
     * @return String
     */
    getStreetNumberFromInput: function () {
      var input = geocodingFieldVars.entryField.val() || ''
      var position = input.indexOf(' ')
      if (position > 0) {
        return input.substr(0, position)
      }
      return ''
    },

    fieldsShownOnLoad: false,

    /**
     * shows the address fields
     */
    showFields: function () {
      var focusField = null
      for (var formField in geocodingFieldVars.relatedFields) {
        if (
          !Object.prototype.hasOwnProperty.call(
            geocodingFieldVars.relatedFields,
            formField
          )
        ) {
          continue
        }
        var fieldToSet = geocodingFieldVars.getRelatedField(formField)
        var holderToSet = fieldToSet.closest('div.field')
        if (fieldToSet.attr('type') !== 'hidden') {
          focusField = fieldToSet
          holderToSet.removeClass('hide').addClass('show')
          holderToSet
            .find(
              "select[data-has-required='yes'], input[data-has-required='yes'], textarea[data-has-required='yes']"
            )
            .each(function (i, el) {
              jQuery(el)
                .attr('required', 'required')
                .removeAttr('data-has-required')
            })
        }
      }

      if (
        focusField &&
        focusField.length &&
        geocodingFieldVars.fieldsShownOnLoad
      ) {
        focusField.focus()
      }
      geocodingFieldVars.fieldsShownOnLoad = true

      geocodingFieldVars.entryField.removeAttr('required')
      geocodingFieldVars.entryFieldHolder.removeAttr('required')
      geocodingFieldVars.setVisibleInputRequired(false)
      geocodingFieldVars.entryFieldHolder.prev().show()
    },

    /**
     * hides the address fields
     */
    hideFields: function () {
      if (geocodingFieldVars.alwaysShowFields === true) {
        return
      }
      var makeItRequired = false
      for (var formField in geocodingFieldVars.relatedFields) {
        if (
          !Object.prototype.hasOwnProperty.call(
            geocodingFieldVars.relatedFields,
            formField
          )
        ) {
          continue
        }
        var fieldToSet = geocodingFieldVars.getRelatedField(formField)
        var holderToSet = fieldToSet.closest('div.field')
        if (fieldToSet.attr('type') === 'hidden') {
          continue
        }
        if (holderToSet.hasClass(geocodingFieldVars.classForUncompletedField)) {
          continue
        }
        holderToSet.removeClass('show').addClass('hide')
        holderToSet
          .find(
            "select[required='required'], input[required='required'], textarea[required='required']"
          )
          .each(function (i, el) {
            jQuery(el).attr('data-has-required', 'yes').removeAttr('required')
            makeItRequired = true
          })
      }

      if (
        geocodingFieldVars.entryFieldHolder.is(':visible') &&
        makeItRequired
      ) {
        // the original input is visually hidden when the new element is in
        // use, so the requirement lives on the visible lookup input instead.
        if (!geocodingFieldVars.usingNewApi) {
          geocodingFieldVars.entryField.attr('required', 'required')
        }
        geocodingFieldVars.entryFieldHolder.attr('required', 'required')
        geocodingFieldVars.setVisibleInputRequired(true)
      } else {
        geocodingFieldVars.entryField.removeAttr('required')
        geocodingFieldVars.entryFieldHolder.removeAttr('required')
        geocodingFieldVars.setVisibleInputRequired(false)
      }
    },

    /**
     * do the fields to be completed already have values?
     * @return Boolean
     */
    alreadyHasValues: function () {
      var empty = 0
      var count = 0
      for (var formField in geocodingFieldVars.relatedFields) {
        if (
          !Object.prototype.hasOwnProperty.call(
            geocodingFieldVars.relatedFields,
            formField
          )
        ) {
          continue
        }
        var holderToSet = geocodingFieldVars
          .getRelatedField(formField)
          .closest('div.field')
        holderToSet.find('select, input, textarea').each(function (i, el) {
          count++
          var value = jQuery(el).val()
          if (value === '' || value === 0 || value === null) {
            empty++
          }
        })
      }
      if (count === 0) {
        return false
      }
      return empty / count <= geocodingFieldVars.percentageToBeCompleted
    },

    /**
     * removes all the data from the address fields
     */
    clearFields: function () {
      for (var formField in geocodingFieldVars.relatedFields) {
        if (
          !Object.prototype.hasOwnProperty.call(
            geocodingFieldVars.relatedFields,
            formField
          )
        ) {
          continue
        }
        geocodingFieldVars.getRelatedField(formField).val('')
      }
    },

    /**
     * @param String resultAsYesOrNo
     */
    setResults: function (resultAsYesOrNo) {
      return geocodingFieldVars.entryField.attr(
        'data-has-result',
        resultAsYesOrNo
      )
    },

    /**
     * @return Boolean
     */
    hasResults: function () {
      return geocodingFieldVars.entryField.attr('data-has-result') === 'yes'
    },

    /**
     * sets up all the various class options based on the current status
     */
    updateEntryFieldStatus: function () {
      var value = geocodingFieldVars.entryField.val() || ''
      var hasResult = geocodingFieldVars.hasResults()
      var mapLink = geocodingFieldVars.entryFieldHolder.find(
        geocodingFieldVars.viewGoogleMapLinkSelector
      )
      if (hasResult) {
        geocodingFieldVars.entryFieldHolder
          .addClass(geocodingFieldVars.selectedClass)
          .removeClass(geocodingFieldVars.useMeClass)
        mapLink.show()
      } else {
        geocodingFieldVars.entryFieldHolder
          .removeClass(geocodingFieldVars.selectedClass)
          .addClass(geocodingFieldVars.useMeClass)
        mapLink.hide()
      }
      if (value.length > 1) {
        geocodingFieldVars.entryField.addClass(geocodingFieldVars.hasTextClass)
      } else {
        geocodingFieldVars.entryField.removeClass(
          geocodingFieldVars.hasTextClass
        )
      }
    },

    /**
     * @param String escapedLocation
     * @return String|undefined
     */
    getStaticMapImage: function (escapedLocation) {
      if (!geocodingFieldVars.googleStaticMapLink) {
        return
      }
      var string = geocodingFieldVars.googleStaticMapLink
      string = string.split('[ADDRESS]').join(escapedLocation)
      var maxWidth = geocodingFieldVars.entryFieldHolder
        .find('input')
        .outerWidth()
      if (!maxWidth) {
        maxWidth = geocodingFieldVars.defaultWidthOfStaticImage
      }
      maxWidth = Math.round(maxWidth)
      var maxHeight = Math.round(
        maxWidth || geocodingFieldVars.defaultHeightOfStaticImage
      )
      string = string.split('[MAXWIDTH]').join(maxWidth)
      string = string.split('[MAXHEIGHT]').join(maxHeight)
      return string
    },

    /**
     * kept for backwards compatibility with the old API.
     */
    loadDefaultAddress: function () {
      geocodingFieldVars.geocodeAddress(geocodingFieldVars.defaultAddress)
    }
  }

  // Expose public API
  return {
    getVar: function (variableName) {
      if (
        Object.prototype.hasOwnProperty.call(geocodingFieldVars, variableName)
      ) {
        return geocodingFieldVars[variableName]
      }
    },
    setVar: function (variableName, value) {
      for (var key in geocodingFieldVars) {
        if (!Object.prototype.hasOwnProperty.call(geocodingFieldVars, key)) {
          continue
        }
        if (key.toLowerCase() === String(variableName).toLowerCase()) {
          geocodingFieldVars[key] = value
        }
      }
      return this
    },
    init: function () {
      geocodingFieldVars.init()
      return this
    }
  }
}
