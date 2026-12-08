/**
 * AIIDA Booking Widget
 * States: calendar → (date picked) slots appear → (slot picked) Next appears
 *         → form → success
 *
 * @package AIIDA
 */
( function () {
	'use strict';

	document.querySelectorAll( '[data-booking-widget]' ).forEach( initBookingWidget );

	function initBookingWidget( root ) {
		var service  = root.getAttribute( 'data-service' ) || 'Free Consultation';
		var duration = parseInt( root.getAttribute( 'data-duration' ), 10 ) || 30;

		var calGrid       = root.querySelector( '[data-booking-cal-grid]' );
		var monthLabel     = root.querySelector( '[data-booking-month-label]' );
		var prevBtn        = root.querySelector( '[data-booking-prev-month]' );
		var nextBtn        = root.querySelector( '[data-booking-next-month]' );
		var slotsPanel      = root.querySelector( '[data-booking-slots]' );
		var slotsDateEl     = root.querySelector( '[data-booking-slots-date]' );
		var slotsListEl     = root.querySelector( '[data-booking-slots-list]' );
		var selectedTimeRow = root.querySelector( '[data-booking-selected-time]' );
		var backBtn         = root.querySelector( '[data-booking-back]' );
		var form            = root.querySelector( '[data-booking-form]' );
		var statusEl        = root.querySelector( '[data-booking-status]' );
		var submitBtn        = root.querySelector( '[data-booking-submit]' );

		var steps = {};
		root.querySelectorAll( '[data-booking-step]' ).forEach( function ( el ) {
			steps[ el.getAttribute( 'data-booking-step' ) ] = el;
		} );

		var today = new Date();
		var viewYear = today.getFullYear();
		var viewMonth = today.getMonth(); // 0-indexed

		var state = {
			selectedDate: null,      // 'YYYY-MM-DD'
			selectedDateLabel: null, // 'Friday, July 24'
			selectedSlot: null,      // { start, end, label }
		};

		var MONTH_NAMES = [ 'January','February','March','April','May','June','July','August','September','October','November','December' ];
		var WEEKDAY_NAMES = [ 'Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday' ];

		function pad( n ) { return n < 10 ? '0' + n : '' + n; }
		function isoDate( y, m, d ) { return y + '-' + pad( m + 1 ) + '-' + pad( d ); }

		function renderCalendar() {
			monthLabel.textContent = MONTH_NAMES[ viewMonth ] + ' ' + viewYear;
			calGrid.innerHTML = '';

			var firstOfMonth = new Date( viewYear, viewMonth, 1 );
			// Convert JS Sunday=0 to Monday-first index (Mon=0 ... Sun=6)
			var startOffset = ( firstOfMonth.getDay() + 6 ) % 7;
			var daysInMonth = new Date( viewYear, viewMonth + 1, 0 ).getDate();

			var todayMidnight = new Date( today.getFullYear(), today.getMonth(), today.getDate() );

			for ( var i = 0; i < startOffset; i++ ) {
				calGrid.appendChild( document.createElement( 'span' ) );
			}

			for ( var d = 1; d <= daysInMonth; d++ ) {
				var dateObj = new Date( viewYear, viewMonth, d );
				var dayOfWeek = dateObj.getDay(); // 0 Sun ... 6 Sat
				var isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
				var isPast = dateObj < todayMidnight;
				var iso = isoDate( viewYear, viewMonth, d );

				var btn = document.createElement( 'button' );
				btn.type = 'button';
				btn.className = 'aiida-booking__cal-day';
				btn.textContent = d;

				if ( !isWeekend && !isPast ) {
					btn.classList.add( 'aiida-booking__cal-day--available' );
					btn.addEventListener( 'click', function ( evt ) {
						var target = evt.currentTarget;
						selectDate( target.getAttribute( 'data-iso' ), target );
					} );
					btn.setAttribute( 'data-iso', iso );
				} else {
					btn.disabled = true;
				}

				if ( state.selectedDate === iso ) {
					btn.classList.add( 'aiida-booking__cal-day--selected' );
				}

				calGrid.appendChild( btn );
			}

			prevBtn.disabled = ( viewYear === today.getFullYear() && viewMonth <= today.getMonth() );
		}

		prevBtn.addEventListener( 'click', function () {
			viewMonth--;
			if ( viewMonth < 0 ) { viewMonth = 11; viewYear--; }
			renderCalendar();
		} );

		nextBtn.addEventListener( 'click', function () {
			viewMonth++;
			if ( viewMonth > 11 ) { viewMonth = 0; viewYear++; }
			renderCalendar();
		} );

		function selectDate( iso, btnEl ) {
			state.selectedDate = iso;
			state.selectedSlot = null;

			calGrid.querySelectorAll( '.aiida-booking__cal-day--selected' ).forEach( function ( el ) {
				el.classList.remove( 'aiida-booking__cal-day--selected' );
			} );
			if ( btnEl ) btnEl.classList.add( 'aiida-booking__cal-day--selected' );

			var dateObj = new Date( iso + 'T00:00:00' );
			state.selectedDateLabel = WEEKDAY_NAMES[ dateObj.getDay() ] + ', ' + MONTH_NAMES[ dateObj.getMonth() ] + ' ' + dateObj.getDate();
			slotsDateEl.textContent = state.selectedDateLabel;

			slotsPanel.hidden = false;
			loadSlots( iso );
		}

		function loadSlots( iso ) {
			slotsListEl.innerHTML = '<p class="aiida-booking__slots-empty">Loading times…</p>';

			var url = aiidaBooking.endpoint + '?action=availability&date=' + encodeURIComponent( iso );

			fetch( url )
				.then( function ( res ) { return res.json(); } )
				.then( function ( data ) {
					renderSlots( ( data && data.slots ) ? data.slots : [] );
				} )
				.catch( function () {
					// Endpoint unreachable — fall back to a generic 9–5 range client-side
					// so the widget still works rather than showing nothing.
					renderSlots( fallbackSlots() );
				} );
		}

		function fallbackSlots() {
			var slots = [];
			for ( var h = 9; h < 17; h++ ) {
				[ 0, 30 ].forEach( function ( m ) {
					var start = pad( h ) + ':' + pad( m );
					var endMinutes = h * 60 + m + duration;
					var endH = Math.floor( endMinutes / 60 );
					var endM = endMinutes % 60;
					var end = pad( endH ) + ':' + pad( endM );
					var d = new Date(); d.setHours( h, m );
					var label = d.toLocaleTimeString( 'en-AU', { hour: 'numeric', minute: '2-digit' } ).toLowerCase().replace( ' ', '' );
					slots.push( { start: start, end: end, label: label } );
				} );
			}
			return slots;
		}

		function renderSlots( slots ) {
			slotsListEl.innerHTML = '';

			if ( !slots.length ) {
				slotsListEl.innerHTML = '<p class="aiida-booking__slots-empty">No times available this day.</p>';
				return;
			}

			slots.forEach( function ( slot ) {
				var row = document.createElement( 'div' );
				row.className = 'aiida-booking__slot';

				var btn = document.createElement( 'button' );
				btn.type = 'button';
				btn.className = 'aiida-booking__slot-btn';
				btn.textContent = slot.label;

				btn.addEventListener( 'click', function () {
					var wasSelected = row.classList.contains( 'aiida-booking__slot--selected' );

					slotsListEl.querySelectorAll( '.aiida-booking__slot' ).forEach( function ( r ) {
						r.classList.remove( 'aiida-booking__slot--selected' );
						var next = r.querySelector( '.aiida-booking__slot-next' );
						if ( next ) next.remove();
					} );

					if ( wasSelected ) {
						state.selectedSlot = null;
						return;
					}

					row.classList.add( 'aiida-booking__slot--selected' );
					state.selectedSlot = slot;

					var nextBtnEl = document.createElement( 'button' );
					nextBtnEl.type = 'button';
					nextBtnEl.className = 'aiida-booking__slot-next';
					nextBtnEl.textContent = 'Next';
					nextBtnEl.addEventListener( 'click', goToForm );
					row.appendChild( nextBtnEl );
				} );

				row.appendChild( btn );
				slotsListEl.appendChild( row );
			} );
		}

		function goToForm() {
			if ( !state.selectedDate || !state.selectedSlot ) return;

			selectedTimeRow.hidden = false;
			selectedTimeRow.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="currentColor"><path d="m612-292 56-56-148-148v-184h-80v216l172 172ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-400Zm0 320q133 0 226.5-93.5T800-480q0-133-93.5-226.5T480-800q-133 0-226.5 93.5T160-480q0 133 93.5 226.5T480-160Z"/></svg>' +
				state.selectedSlot.label + ' &ndash; ' + state.selectedDateLabel + ', ' + viewYear;

			showStep( 'form' );
			backBtn.hidden = false;
		}

		backBtn.addEventListener( 'click', function () {
			showStep( 'calendar' );
			backBtn.hidden = true;
		} );

		function showStep( name ) {
			Object.keys( steps ).forEach( function ( key ) {
				steps[ key ].hidden = ( key !== name );
			} );
		}

		form.addEventListener( 'submit', function ( e ) {
			e.preventDefault();

			if ( !form.checkValidity() ) {
				form.reportValidity();
				return;
			}
			if ( !state.selectedDate || !state.selectedSlot ) {
				setStatus( 'Please select a date and time first.', 'error' );
				return;
			}

			var formData = new FormData( form );
			var payload = {
				service:     service,
				date:        state.selectedDate,
				time_start:  state.selectedSlot.start,
				time_end:    state.selectedSlot.end,
				duration:    duration,
				name:        formData.get( 'name' ),
				email:       formData.get( 'email' ),
				phone:       formData.get( 'phone' ),
				location:    formData.get( 'location' ),
				message:     formData.get( 'message' ),
			};

			submitBtn.disabled = true;
			setStatus( '', '' );

			fetch( aiidaBooking.endpoint, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify( payload ),
			} )
				.then( function ( res ) { return res.json(); } )
				.then( function ( result ) {
					submitBtn.disabled = false;

					if ( result && result.success ) {
						root.querySelector( '[data-booking-success-message]' ).textContent = result.message || 'Your consultation is booked. Check your email for confirmation.';
						showStep( 'success' );
						backBtn.hidden = true;
					} else {
						setStatus( ( result && result.error ) ? result.error : 'Something went wrong — please try again.', 'error' );
					}
				} )
				.catch( function () {
					submitBtn.disabled = false;
					setStatus( 'Network error — please try again.', 'error' );
				} );
		} );

		function setStatus( message, type ) {
			statusEl.textContent = message;
			statusEl.classList.remove( 'is-error', 'is-success' );
			if ( type ) statusEl.classList.add( 'is-' + type );
		}

		renderCalendar();
	}
} )();