var currentHowl, currentTimer, infowindow;
var isNavigatingFromHistory = false;

$.ajaxSetup({
  cache: true
});

$( document ).ajaxError(function(event, request, settings, thrownError) {
  if (thrownError === "abort") {
    console.warn(`Request aborted; continuing to type.`)
  } else {
    binkAlert(`Server Error`, `The error is: ${thrownError}`);
  }
});

$(document).on("click", "a[href^='#']", function (e) {
  var href = $(this).attr("href");
  if (!href || href === "#") return;
  e.preventDefault();
  navigate(href);
});

$(window).on("popstate", function () {
  if (isNavigatingFromHistory) return;
  loadFromHash({ fromPopstate: true });
});

$(document).ready(function() {
  $("#playButton").click(playHowl);
  $("#stopButton").click(stopHowl);
  $("#pauseButton").click(pauseHowl);
  $("#nextButton").click(nextHowl);
  $("#prevButton").click(previousHowl);

	$("#logoutButton").click(logout);
	$("#loginButton").click(login);
	$("a#adminButton").click(function() {
		$('#password').val('');
		$('#adminModal').modal('show');
	})

  if (location.hash && location.hash !== "#") {
    history.replaceState({ hash: location.hash }, "", location.hash);
  }

  loadFromHash({ initial: true });

  $.get("/admin/loggedin").done(function(data) {
		if (data.admin) {
			showAdmin();
		}
		else {
			hideAdmin();
		}
  })
}) //document.ready

function setHashQuietly(hash) {
  var target = hash && hash.charAt(0) === "#" ? hash : "#" + (hash || "");
  if (location.hash === target) return;

  isNavigatingFromHistory = true;
  if (typeof history.replaceState === "function") {
    history.replaceState({ hash: target }, "", target);
  } else {
    location.hash = target;
  }
  setTimeout(function () {
    isNavigatingFromHistory = false;
  }, 0);
}

function navigate(hash, state) {
  var target = hash && hash.charAt(0) === "#" ? hash : "#" + (hash || "");
  if (location.hash !== target) {
    history.pushState(state || { hash: target }, "", target);
  }
  loadFromHash({ fromNavigate: true });
}

function loadFromHash(options) {
  var opts = options || {};
  var hash = location.hash || "";

  if (hash == "#browse") {
    loadBrowse({ skipHash: true });
  } else if (hash == "#history") {
    loadHistoricJams({ skipHash: true });
  } else if (hash == "#manage") {
    loadManage({ skipHash: true });
  } else if (hash == "#map") {
    loadMap({ skipHash: true });
  } else if (hash == "#playlist") {
    showPlaylist({ skipHash: true });
  } else if (hash.indexOf("#jams-") == 0) {
    loadJam(hash.slice("#jams-".length), { skipHash: true });
  } else if (hash.indexOf("#edit-jam-") == 0) {
    editJam(hash.slice("#edit-jam-".length), { skipHash: true });
  } else if (hash.indexOf("#edit-locations-") == 0) {
    editEntity("locations", hash.slice("#edit-locations-".length), { skipHash: true });
  } else if (hash.indexOf("#edit-bands-") == 0) {
    editEntity("bands", hash.slice("#edit-bands-".length), { skipHash: true });
  } else if (hash.indexOf("#edit-musicians-") == 0) {
    editEntity("musicians", hash.slice("#edit-musicians-".length), { skipHash: true });
  } else if (hash.indexOf("#edit-staff-") == 0) {
    editEntity("staff", hash.slice("#edit-staff-".length), { skipHash: true });
  } else if (hash.indexOf("#edit-roles-") == 0) {
    editEntity("roles", hash.slice("#edit-roles-".length), { skipHash: true });
  } else if (hash.indexOf("#edit-instruments-") == 0) {
    editEntity("instruments", hash.slice("#edit-instruments-".length), { skipHash: true });
  } else if (hash.indexOf("#musicians-") == 0) {
    loadEntity("musicians", hash.slice("#musicians-".length), { skipHash: true });
  } else if (hash.indexOf("#locations-") == 0) {
    loadEntity("locations", hash.slice("#locations-".length), { skipHash: true });
  } else if (hash.indexOf("#bands-") == 0) {
    loadEntity("bands", hash.slice("#bands-".length), { skipHash: true });
  } else if (hash.indexOf("#staff-") == 0) {
    loadEntity("staff", hash.slice("#staff-".length), { skipHash: true });
  } else {
    loadRecentJams({ skipHash: true });
  }
}

// HOWL FUNCTIONS
function playImmediately(setTitle, path) {
  $("#currentlyPlaying").text(`${setTitle}`);
  if (typeof currentHowl !== 'undefined') {
    currentHowl.stop();
    currentHowl.unload();
  }
  currentHowl = new Howl({
    html5: true,
    preload: true,
    autoplay: true,
    src: [path]
  })
  playHowl();
  currentHowl.on('end', function() {
    nextHowl();
  })
}

function updatePosition() {
  if (typeof currentHowl !== 'undefined') {
    var seekTime = currentHowl.seek();
    var cursorTimeString = formatSecondsIntoTime(Math.round(seekTime));
    var duration = currentHowl.duration();
    var durationTime = formatSecondsIntoTime(Math.round(duration));
    $('#position').attr('max', duration);
    $('#position')[0].value = seekTime;
    $('#timeAndCursor').html(`${cursorTimeString} / ${durationTime}`)
  } else {
    $('#timeAndCursor').html(`-:-- / -:--`)
  }
}

function formatSecondsIntoTime(secs) {
  var minutes = Math.floor(secs / 60) || 0;
  var seconds = (secs - minutes * 60) || 0;

  return minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
}

function playHowl() {
  //it exists, so it was stopped or paused
  if (typeof currentHowl !== "undefined" && ! currentHowl.playing()) { 
    currentHowl.play();
    $("#pauseButton").removeClass("disabled");
    $("#playButton").addClass("disabled");
    $('#position').removeAttr('disabled');
    $('#position').off('change');
    $('#position').on('change', seekHowl);
    if (typeof currentTimer !== "undefined")
      clearInterval(currentTimer);
    currentTimer = setInterval(updatePosition, 500);
  } else { //it is not loaded, so let's check the playlist
    grabPlaylistThen(function(results) {
      if (results.length > 0) {
        playImmediately(results[0].title, results[0].path);
      }
    })
  }
}

function seekHowl(e) {
  if (typeof currentHowl !== "undefined") { 
    if (typeof currentTimer !== "undefined")
      clearInterval(currentTimer);
    var newPosition = $('#position').val();
    currentHowl.seek(newPosition);

    var cursorTimeString = formatSecondsIntoTime(Math.round(newPosition));
    var duration = currentHowl.duration();
    var durationTime = formatSecondsIntoTime(Math.round(duration));
    $('#timeAndCursor').html(`${cursorTimeString} / ${durationTime}`)

    currentTimer = setInterval(updatePosition, 500);
  }
}

function stopHowl() {
  if (typeof currentHowl !== "undefined") {
    $("#pauseButton").addClass("disabled");
    $("#playButton").removeClass("disabled");
    currentHowl.stop();
    clearInterval(currentTimer);
    $('#timeAndCursor').html('0:00 / 0:00')
    $('#position').attr('min', 0);
    $('#position').attr('max', 0);
    $('#position').attr('disabled', true);
  } else {
    console.log(`No howl; doing nothing.`);
  }
}

function pauseHowl() {
  if (typeof currentHowl !== "undefined") {
    $("#pauseButton").addClass("disabled");
    $("#playButton").removeClass("disabled");
    currentHowl.pause();
    clearInterval(currentTimer);
  } else {
    console.log(`No howl; doing nothing.`);
  }
}

function previousHowl() {
  if (typeof currentHowl !== "undefined") {
    grabPlaylistThen(function(results) {
      var currentPath = currentHowl._src;
      var currentTitle = $('#currentlyPlaying').text();
      var idx = results.findIndex(function(item) {
        return (item.title === currentTitle) && (item.path === currentPath);
      })
      var next = idx - 1;
      if (next < 0) {
        stopHowl();
      } else {
        playImmediately(results[next].title, results[next].path);
      }
    })
  } else {
    console.log(`No howl; doing nothing.`);
  }
}

function nextHowl() {
  if (typeof currentHowl !== "undefined") {
    grabPlaylistThen(function(results) {
      var currentPath = currentHowl._src;
      var currentTitle = $('#currentlyPlaying').text();
      var idx = results.findIndex(function(item) {
        return (item.title === currentTitle) && (item.path === currentPath);
      })
      var next = idx + 1;
      if (next >= results.length) {
        stopHowl();
      } else {
        playImmediately(results[next].title, results[next].path);
      }
    })
  } else {
    console.log(`No howl; doing nothing.`);
  }
}

//PLAYLIST FUNCTIONS
function grabPlaylistThen(playlistCb) {
  $.get('/api/playlist').done(function(results) {
    playlistCb(results);
  })
}

function showPlaylist(options) {
  var opts = options || {};
	$('.nav-link.active').removeClass('active');
	$("#main").html("Loading...")
  if (!opts.skipHash) setHashQuietly("#playlist");
	$.get("/views/playlist", function(view) {
    $('#main').html(view);
    $(window).scrollTop(0);
  })
}

function removePlaylistItem(num) {
  $.ajax({
		method : "DELETE",
		url : `/api/playlist/${num}`,
  }).done(function(e) {
    showPlaylist();
  });
}

function enqueueItem(title, path) {
  var arr = [
    {
      title: title,
      path: path
    }
  ]
  $.ajax({
		method : "POST",
		url : `/api/playlist`,
		contentType: "application/json",
    json: true,
    data: JSON.stringify(arr)
  });
}

// fancy schmancy script loading stuff.
//
// pass an array of scriptNames, which will load views. but it also
// checks that the javascript is not only loaded on the page, but has
// finished executing; this is the checkLoaded() call.  we will async
// call checkLoaded until it comes back true and then we'll call you
// back.  checkLoaded() returns a boolean of variables that ought to
// be initialized before we can move on.
function loadScripts(scriptNames, checkLoaded, callback) {
  //only load the script if it isn't loaded yet
  scriptNames.forEach(function(scriptName) {
    //look for an existing script holder
    if ($(`#${scriptName}Holder`).length === 0) {
      //the holder does not exist; create it.
      $('#scriptHolders').append(`<div id='${scriptName}Holder'></div>`);
    }
    //separately, we need to check if the holder has a script in it.
    if ($(`#${scriptName}Holder`).html() === "") {
      //grab the script holder from the views
      $.get(`/views/scriptHolders/${scriptName}`, function(view) {
        //put the script(s) in an element on the page
        $(`#${scriptName}Holder`).html(view);
      }) //load the scriptholder view
    }
  })

  //call checkloaded super often to see if we're done
  var waitForExecution = setInterval(function() {
    if (checkLoaded()) {
      clearInterval(waitForExecution); //we're done; clear the interval
      callback(); //things are ready; resume life
    }
  }, 50); //checkloaded
}

function createNew() {
  $('#navbarSupportedContent').removeClass('show');
	$.ajax({
		method : "POST",
		url : "/admin/jam",
		contentType : "application/json"
	}).done(function(msg) {
		editJam(msg.id);
	})
}

function bootstrapTableLoaded() {
  return (typeof $().bootstrapTable === "function");
}


function loadManage(options) {
  var opts = options || {};
  $('.nav-link.active').removeClass('active');
  $('#navbarSupportedContent').removeClass('show');
  if (!opts.skipHash) setHashQuietly("#manage");

  $.get('/views/manage', function(view) {
    $('#main').html(view);

    var myColumns = [{
      field:'type',
      title:'Type'
    }, {
      field:'name',
      title:'Name',
      sortable: true,
      order: 'desc',
      formatter: entityNameFormatter
    }, {
      field:'id',
      title:'Actions',
      formatter: entityActionFormatter
    }];

		loadScripts(['bootstrapTable'], bootstrapTableLoaded, function() {
      $('#entitiesTable').bootstrapTable({
        columns: myColumns,
        url: '/admin/entities/search',
        sidePagination: 'server',
        pagination: true,
        search: true,
        showRefresh: true,
        showColumns: true,
        pageList: [3,5,10,20,50,100],
        sortOrder: 'desc',
        iconsPrefix: 'bi',
        toolbar: '#toolbar',
        queryParams: function(params) {
          params.type = $('input[name=typeFilter]:checked').val();
          return params;
        }
      }); //bootstrapTable init
      $(window).scrollTop(0);
      $('input[name=typeFilter]').click(function(e) {
        $('#entitiesTable').bootstrapTable('refresh');
      })
      $('.newButton').click(newButtonClicked);
    }) //loadScript + callback
  }) //manage view is loaded
}

function newButtonClicked(e) {
  var type = $(e.target).data('type');
  createEntity(type, "untitled", function(msg) {
    editEntity(type, msg.id);
  })
}

function loadBrowse(options) {
  var opts = options || {};
	$('.nav-link.active').removeClass('active');
	$('#browseButton').addClass('active');
  $('#navbarSupportedContent').removeClass('show');
  if (!opts.skipHash) setHashQuietly("#browse");

	$.get('/views/browse', function(view) {
		$('#main').html(view);
    var myColumns = [{
      field:'date',
      title:'Date',
      sortable: true,
      order: 'desc',
      formatter: dateFormatter
    }, {
      field:'title',
      title:'Title',
      formatter: titleFormatter
    }, {
      field:'location.name',
      title:'Location',
      formatter: locationFormatter
    }, {
      field:'band.name',
      title:'Band',
      formatter: bandFormatter
    }, {
      field:'hasTracks',
      title:'Attributes',
      formatter: attributesFormatter
    }];

    if ($('#admin').data('admin')) {
      myColumns.push(actionsColumn = {
        field:'id',
        title:'Actions',
        formatter: adminJamActionFormatter
      });
    }

		loadScripts(['bootstrapTable'], bootstrapTableLoaded, function() {
      $('#jamTable').bootstrapTable({
				columns: myColumns,
				url: '/api/search',
				sidePagination: 'server',
				pagination: true,
				search: true,
				showRefresh: true,
				showColumns: true,
				pageList: [3,5,10,20,50,100],
				sortOrder: 'desc',
				iconsPrefix: 'bi'
			}); //bootstrapTable init
      $(window).scrollTop(0);
    }) //loadScript + callback
	}) //.get the browse view
} //loadBrowse()

function locationFormatter(value, row) {
	if (row.location) {
    return `<a href="#locations-${row.location.id}">${value}</a>`;
	} else {
		return '-'
	}
}

function bandFormatter(value, row) {
	if (row.band) {
    return `<a href="#bands-${row.band.id}">${value}</a>`;
	} else {
		return '-';
	}
}

function titleFormatter(value, row) {
  return `<a href="#jams-${row.id}">${value}</a>`;
}

function dateFormatter(value) {
  if (!value) return null;
  var d = new Date(value);
  return d.toISOString().split('T')[0]; // Returns 'YYYY-MM-DD'
}

function entityNameFormatter(value, row) {
  if (row.type === "roles" || row.type === "instruments") {
    return `${value}`;
  } else {
    return `<a href="#${row.type}-${row.id}">${value}</a>`;
  }
}

function entityActionFormatter(value, row) {
    return  `<a href="#edit-${row.type}-${row.id}"><i class="bi bi-pencil-square me-1"></i></a>` +
          `<a href="javascript:deleteEntity('${row.type}', ${row.id});"><i class="bi bi-trash"></i></a>`;

}

function attributesFormatter(value, row) {
  var toRet = '';
  if (row.hasTracks) {
    toRet += '<i class="bi bi-music-note-beamed me-1"></i>';
  } 
  if (row.hasPics) {
    toRet += '<i class="bi bi-image me-1"></i>';
  }
  if (row.hasVids) {
    toRet += '<i class="bi bi-camera me-1"></i>';
  }
  if (row.private) {
    toRet += '<i class="bi bi-key me-1"></i>';
  }
  return toRet;
}

function adminJamActionFormatter(value) {
  return `<a href="javascript:deleteJam(${value});"><i class="bi bi-trash me-1"></i></a>` +
  `<a href="#edit-jam-${value}"><i class="bi bi-pencil-square me-1"></i></a>` +
  `<a href="#jams-${value}"><i class="bi bi-binoculars me-1"></i></a>`;
}

function showAdmin()
{
	$.get('/views/admin/dropdown', function(view) {
    $('#adminItem').html(view);
    $('#adminItem').addClass('dropdown');
		$("#logoutButton").click(logout);
		$('#newButton').click(createNew);
	})
}

function hideAdmin()
{
	$('#adminItem').removeClass('dropdown');
	var html = "";
	html += '<a href="javascript:" class="nav-link" id="adminButton">Admin</a>';
	$('#adminItem').html(html);
	$('#modalAlert').html('');

	$("a#adminButton").click(showLoginModal);
}

function logout()
{
	$.ajax({
		method : "PUT",
		url : "/admin/logout"
	}).done(function(msg) {
		hideAdmin();
		loadRecentJams();
	});
}

function login() {
	var sendThem = {
		password : $("#password").val()
	}

	$.ajax({
		method : "POST",
		url : "/admin/login",
		contentType : "application/json",
		data : JSON.stringify(sendThem)
	}).done(function(msg) {
		var data = JSON.parse(msg)
		if (data.valid) {
			$('#loginModal').modal('hide');
			showAdmin();
			loadRecentJams();
		} else // invalid password
		{
			$('#alert-container').children().remove();
			$('#alert-container').append('<div class="alert alert-primary" role="alert">Incorrect password! Try again!</div>')
			$('#password').val('');
			$('#password').focus();
		}
	}).fail(function() { //failure connecting or similar
		$('#alert-container').children().remove();
		$('#alert-container').append(`<div class="alert alert-primary" role="alert">Error occurred while logging in: ${jqXHR.responseText}</div>`)
		$('#password').val('');
		$('#password').focus();
	});
}

function showLoginModal() {
	$.get('/views/loginModal', function(view) {
		$('#main').append(view);
		$('#loginModal').modal('show', { keyboard:true});
		$('#loginButton').click(login);
		$('#password').focus();
		$("INPUT#password").keypress(function(event) {
			if (event.keyCode == 13 || event.which == 13) {
					event.preventDefault();
					login();
			}
		})
	})
}

function editEntity(type, id, options) {
  var opts = options || {};
  if (!opts.skipHash) setHashQuietly(`#edit-${type}-${id}`);
  $.get(`/views/admin/entity/${type}/${id}`, function(view) {
    $('#main').html(view);
    $('#deleteEntityButton').click(function(event) {
      deleteEntity(type, id);
    })
    $('#entityName').change(function(event) {
      updateEntity(type, id);
    })
    $('#entityLink').change(function(event) {
      updateEntity(type, id);
    })
    if (type === "locations") {
      //we need to load Google Maps regardless of whether there
      //are any coordinates. we're talking about a location, so
      //we want Google Maps features available.
      loadScripts(['googleMaps'], itemMapScriptsLoaded, function() {
        //maps are loaded; now we want an autocomplete search box
        //for the address. we start out with search boundaries
        var placeAutocomplete = new google.maps.places.PlaceAutocompleteElement({
          locationBias: {
            west: 151.1759,
            south: -33.8902,
            east: 151.2631,
            north: -33.8474
          }
        });

      
        //and now we initialize the search box.
        $('#entityAddressHolder').empty().append(placeAutocomplete);

        //when there's already a mapped location, put the address
        //for that location in as a placeholder
        placeAutocomplete.placeholder = $('#entity').data('address');

        //this is the function that runs when they select a place
        placeAutocomplete.addEventListener("gmp-select", function(event) {
          var place = event.placePrediction.toPlace();
          place.fetchFields({
            fields: ['formattedAddress', 'location']
          }).then(function() {
            //grab all the things out of it we need
            var data = place.toJSON();
            var lat = data.location.lat;
            var lon = data.location.lng;
            var address = data.formattedAddress;

            //put them into the "entity", which is a div we use
            //for communicating between jQuery and Pug
            $('#entity').data('address', address);
            $('#entity').data('lat', lat);
            $('#entity').data('lon', lon);

            //map the new location
            mapLocation({ lat: lat, lon: lon });

            //call the generic update entity function
            updateEntity(type, id);
          });
        })
        
        if ($('#entity').data('lat') && $('#entity').data('lon')) {
          if (! Number.isNaN(parseFloat($('#entity').data('lat'))) &&
              ! Number.isNaN(parseFloat($('#entity').data('lat')))) { //more input validation
            
            var location = {
              lat: $('#entity').data('lat'),
              lon: $('#entity').data('lon')
            }

            mapLocation(location);
          }
        }
      }) //loading the scripts
    } //dealing with a location
  })
}

function updateEntity(type, id) {
  var data = {
    id: id,
    name: $('#entityName').val(),
    link: $('#entityLink').val(),
    address: $('#entity').data('address'),
    lat: $('#entity').data('lat'),
    lon: $('#entity').data('lon')
  };

  $.ajax({
		method : "PUT",
		url : `/admin/entity/${type}`,
		contentType : "application/json",
    json: true,
    data: JSON.stringify(data),
  });
}

function deleteEntity(type, id) {
  $.get(`/api/entity/${type}/${id}/search?order=desc&offset=0&limit=1`)
    .done(function(result) {
      showConfirmModal(
        `Are you sure you want to delete ${type} #${id}? It will also be removed from ${result.total} jams!`,
      function() {
        $('#confirmModal').modal('hide');
        actuallyDeleteEntity(type, id);
      })
    })
}

function actuallyDeleteEntity(type, id) {
  $.ajax({
		method: "DELETE",
		url: `/admin/entity/${type}/${id}`
	}).done(function(msg) {
    loadManage();
    binkAlert(`Deleted`, `Successfully deleted ${type} ${id}!`);
	})
}

function loadEntity(type, id, options) {
  var opts = options || {};
	$('.nav-link.active').removeClass('active');
  if (!opts.skipHash) setHashQuietly(`#${type}-${id}`);
	$.get(`/views/entity/${type}/${id}`, function(view) {
		$('#main').html(view);
    $('#deleteEntityButton').click(function(event) {
      deleteEntity(type, id);
    })
    if (type === "locations") {

      if ($('#entity').data('lat') && $('#entity').data('lon')) {
        if (! Number.isNaN(parseFloat($('#entity').data('lat'))) &&
            ! Number.isNaN(parseFloat($('#entity').data('lat')))) { //more input validation
          
          var location = {
            lat: $('#entity').data('lat'),
            lon: $('#entity').data('lon')
          }

          loadScripts(['googleMaps'], itemMapScriptsLoaded, function() {
            mapLocation(location);
          }); //load the google maps API.
        }
      }
    }

    var myColumns = [
      {field:'date',
        title:'Date',
        sortable: true,
        order: 'desc',
        formatter: dateFormatter},
      {field:'title',
          title:'Title',
        formatter: titleFormatter},
      {field:'location.name',
        title:'Location',
        formatter: locationFormatter},
      {field:'band.name',
        title:'Band',
        formatter: bandFormatter},
      {field:'hasTracks',
        title:'Attributes',
        formatter: attributesFormatter},
    ]

    if ($('#entity').data('admin')) {
      myColumns.push(actionsColumn = {
        field:'id',
        title:'Actions',
        formatter: adminJamActionFormatter
      });
    }

		loadScripts(['bootstrapTable'], bootstrapTableLoaded, function() {
			$('#entityJamTable').bootstrapTable({
				columns: myColumns,
				url: `/api/entity/${type}/${id}/search`,
				sidePagination: 'server',
				pagination: true,
				search: true,
				showRefresh: true,
				showColumns: true,
				pageList: [3,5,10,20,50,100],
				sortOrder: 'desc',
				iconsPrefix: 'bi',
			}); //end bootstrapTable definition
      $(window).scrollTop(0);
		}) //loadScript call
	}) //get /type/id
} //load entity

function binkAlert(title, alert) {
	$("#binkAlertText").html(alert)
	$("#binkAlertTitle").html(title)
	$('#binkAlertModal').on('hide.bs.modal', function(e) {
    $('#binkAlertCloseButton').blur();
    $('#binkAlertSecondaryButton').blur();
  })
  $('#binkAlertModal').modal('show');
}

function loadRecentJams(options) {
  var opts = options || {};
	$('.nav-link.active').removeClass('active');
	$('#recentButton').addClass('active');
  $('#navbarSupportedContent').removeClass('show');
	$("#main").html("Loading...")
  if (!opts.skipHash) setHashQuietly("#recent");
	$.get("/views/recent", recentCallback)
}

function recentCallback(view) {
  $('#main').html(view);
  $(window).scrollTop(0);
  $('#navbarSupportedContent').removeClass('show');
  $('.viewJamTitle').click(function() {
    loadJam($(this).data('id'));
  })
  $('.deleteJamButton').click(function() {
    deleteJam($(this).data('id'));
  })
}

function loadHistoricJams(options) {
  var opts = options || {};
	$('.nav-link.active').removeClass('active');
  $('#navbarSupportedContent').removeClass('show');
	$('#historyButton').addClass('active');
	$("#main").html("Loading...")
  if (!opts.skipHash) setHashQuietly("#history");
	$.get("/views/history", historyCallback);
}

function historyCallback(view) {
  $('#main').html(view);
  $(window).scrollTop(0);
  $('.viewJamTitle').click(function() {
    loadJam($(this).data('id'));
  })
  $('.deleteJamButton').click(function() {
    deleteJam($(this).data('id'));
  })
}

function overviewMapScriptsLoaded() {
  return (typeof google === "object" &&
          typeof google.maps === "object" &&
          typeof google.maps.Map === "function" &&
          typeof google.maps.marker === 'object' &&
          typeof google.maps.marker.AdvancedMarkerElement === 'function' &&
          typeof markerClusterer === "object" &&
          typeof markerClusterer.MarkerClusterer === "function"
        );
}

function itemMapScriptsLoaded() {
  return (typeof google === "object" &&
          typeof google.maps === "object" &&
          typeof google.maps.Map === "function" &&
          typeof google.maps.marker === 'object' &&
          typeof google.maps.marker.AdvancedMarkerElement === 'function'
        );
}

function loadMap(options) {
  var opts = options || {};
  $('#navbarSupportedContent').removeClass('show');
  $('.nav-link.active').removeClass('active');
  $('#mapButton').addClass('active');
  if (!opts.skipHash) setHashQuietly("#map");
  $("#main").html("Loading...")
  loadScripts(['googleMaps', 'markerClusterer'], overviewMapScriptsLoaded, function() {
		$('#main').html('<div class="position-absolute w-100 h-100" id="map-canvas"></div>');
		var map = new google.maps.Map($("#map-canvas")[0], {
			  center: {
          lat: 39.944465,
          lng: -97.350595
        },
			  zoom: 5,
        mapId: 'overviewMap',
        fullscreenControl: false,
        mapTypeControl: false,
        streetViewControl: false,
        zoomControl: true,
        zoomControlOptions: {
          position: google.maps.ControlPosition.RIGHT_TOP,
        }
		});
    $.get('/api/maplocations', function(data) {
      var markers = [];
      data.forEach(function(thislocation) {
        var thismarker = new google.maps.marker.AdvancedMarkerElement({
          position: thislocation,
          map: map
        });
        thismarker.addListener('gmp-click', function(event) {
          if (infowindow)
    				infowindow.close();
    			infowindow = new google.maps.InfoWindow();
    			$.get(`/views/infowindow/${thislocation.id}`, function(html) {
            infowindow.setContent(html);
      			infowindow.open(map, thismarker);
          })
        })
        markers.push(thismarker);
      })  //populate the map with markers
      var markercluster = new markerClusterer.MarkerClusterer({map, markers});
    }) //grap the map locations
  }) //grap the scripts
} //loadMap()


function downloadJamZip(jamid) {
  window.location.href = `/api/jam/${jamid}/zip`;
}

function loadJam(id, options) {
  var opts = options || {};
  if (!opts.skipHash) setHashQuietly(`#jams-${id}`);
	$('.nav-link.active').removeClass('active');
	$.get(`/views/jam/${id}`, function(view) {
		$('#main').html(view);
    $('#deleteJamButton').click(function() {
      deleteJam(id);
    });
    $('#downloadJamZipButton').click(function() {
      downloadJamZip($(this).data('id'));
    })

    var lat = parseFloat($('#jam').data('lat'));
    var lon = parseFloat($('#jam').data('lon'));
    if (! Number.isNaN(lat) && ! Number.isNaN(lon)) {
      loadScripts(['googleMaps'], itemMapScriptsLoaded, function() {
        mapLocation({
          lat: lat,
          lon: lon
        });
      })
      $(window).scrollTop(0);
    }
	})
}

function deleteJam(id) {
  showConfirmModal(
    `Are you sure you want to delete jam ${id}? All media will be removed as well.`,
  function() {
    actuallyDeleteJam(id);
  })
}

function actuallyDeleteJam(id) {
  $('#confirmModal').modal('hide');
  $.ajax({
		method : "DELETE",
		url : `/admin/jam/${id}`,
		contentType : "application/json"
	}).done(function(msg) {
    binkAlert(`Deleted`, `Successfully deleted jam ${id}!`);
    $('#binkAlertModal').on('hide.bs.modal', function(e) {
      loadRecentJams();
    })
  })
}


function trackTitleFormatter(value, row, element) {
  var toRet = $('<input>', {
    class: `form-control form-control-sm track-title`,
    type: `text`,
    id: `track-title-${row.id}`,
    tabIndex: (element * 2) + 1000,
  })

  toRet.data(`track-id`, row.id);
  toRet.on('change', () => {trackChanged(toRet)});
  toRet.val(value);

  return toRet;
}

function trackNotesFormatter(value, row, element) {
  var toRet = $('<input>', {
    class: `form-control form-control-sm track-notes`,
    type: `text`,
    id: `track-notes-${row.id}`,
    placeholder: `Add notes to this track`,
    tabIndex:(element * 2) + 1001,
  })

  toRet.data(`track-id`, row.id);
  toRet.on('change', () => {trackChanged(toRet)});
  toRet.val(value);

  return toRet;
}

function reloadTracksSection(id, focus) {
  var jamid = $('#jam').data('id');
  loadScripts(['bootstrapTable'], bootstrapTableLoaded, function() {

    $('#tracksTable').bootstrapTable({
      columns: [
        {field:'num',
          title:'#',
          width: '5',
          sortable: true,
          order: 'desc'},
        {field:'title',
          title:'Title',
          formatter: trackTitleFormatter},
        {field: 'notes',
          title:'Notes',
          formatter: trackNotesFormatter},
        {field: 'id',
          width: '100',
          title: 'Actions',
          formatter: trackActionsFormatter}
      ],
      url: `/admin/jam/${jamid}/tracks`,
      pagination: false,
      search: false,
      showRefresh: true,
      showColumns: true,
      iconsPrefix: 'bi',
      buttons: {
        btnStripTracks: {
          text: 'Strip Tracks',
          icon: 'bi bi-stars',
          event: stripTrackNumbers,
          attributes: {
            title: 'Strip the tracks of their extension and ordering prefix'
          }
        },
        btnSyncTracks: {
          text: 'Sync Tracks',
          icon: 'bi bi-arrow-repeat',
          event: function() {
            syncMedia('tracks');
          },
          attributes: {
            title: 'Synchronize track listing with what has been uploaded'
          } //synctracks attributes
        },
        btnInsertSetBreak: {
          text: 'Insert Set Break',
          icon: 'bi bi-file-break',
          event: function() {
            addSetBreak();
          },
          attributes: {
            title: 'Inserts a set break, indicating that there was a change in context between recordings'
          } //setbreak attributes
        }, //setbreaks definition
        btnDownloadTracks: {
          text: 'Download Tracks',
          icon: 'bi bi-file-zip',
          event: function() {
            downloadJamZip(jamid);
          },
          attributes: {
            title: 'Downloads all the tracks as a ZIP file'
          } //downloadtracks attributes
        } //downloadtracks definition
      } //buttons definition
    }) //bootstrapTable call
  }) //loadScripts call
}

function reloadDropZone(id) {
  $.get("/views/admin/dropzone/template", function(loadedPreviewTemplate) {
    var theZone = new Dropzone('#theZone', {
      url: `/admin/jam/${id}/files`,
      previewsContainer: "#filePreviews",
      createImageThumbnails: true,
      previewTemplate: loadedPreviewTemplate,
      uploadMultiple: true,
      parallelUploads: 10
    }); //define the drop zone

    theZone.on('completemultiple', function(files) {
      files.forEach(function(thisfile) {
        if (thisfile.status === "success") {
          $('.dz-success-mark', thisfile.previewElement).removeClass('invisible');
        } else if (thisfile.status === "error") {
          $('.dz-error-mark', thisfile.previewElement).removeClass('invisible');
        }
      })
    })
  }) //get the dropzone template
}

function vidChanged(element) {
  var elementToGetVIDID = $(element);
  var vidid = elementToGetVIDID.data('vid-id');

  var videoTitleJQ = $(`#vid-title-${vidid}`);
  var newTitle = videoTitleJQ.val();

  var videoNotesJQ = $(`#vid-notes-${vidid}`);
  var newNotes = videoNotesJQ.val();

  if (videoTitleJQ.data('previousTitle') !== newTitle ||
      videoNotesJQ.data('previousNotes') !== newNotes) {
    videoTitleJQ.data('previousTitle', newTitle);
    videoNotesJQ.data('previousNotes', newNotes);

    var jamid = $('#jam').data('id');
    var toSend = {
      title: newTitle,
      notes: newNotes
    };

    $.ajax({
      method : "PUT",
      url : `/admin/jam/${jamid}/vid/${vidid}`,
      contentType : "application/json",
      json: true,
      data: JSON.stringify(toSend)
    });
  }
}

function vidTitleFormatter(value, row, element) {
  var toRet = $('<input>', {
    class: `form-control form-control-sm vid-title`,
    type: `text`,
    id: `vid-title-${row.id}`,
    tabIndex: (element * 2) + 5000
  })

  toRet.data(`vid-id`, row.id);
  toRet.on('change', () => {vidChanged(toRet)});
  toRet.val(value);

  return toRet;
}

function vidNotesFormatter(value, row, element) {
  var toRet = $('<input>', {
    class: `form-control form-control-sm vid-notes`,
    type: `text`,
    id: `vid-notes-${row.id}`,
    placeholder: `Add notes for this video`,
    tabIndex: (element * 2) + 5001
  })

  toRet.data(`vid-id`, row.id);
  toRet.on('change', () => {vidChanged(toRet)});
  toRet.val(value);

  return toRet;
}

function vidActionsFormatter(value, row) {
  var holder = $('<div>');

  /**
   * Construct the delete button
   */
  var deleter = $('<a>', {
    href: 'javascript:'
  })
  var deleteButton = $('<i>', {
    class: 'bi bi-trash me-1'
  });
  deleter.on('click', () => {
    deleteVid(value);
  });
  deleter.append(deleteButton);

  /**
   * Construct the download button
   */
  var downloader = $('<a>', {
    href: row.path
  })
  var downloadButton = $('<i>', {
    class: 'bi bi-download me-1'
  });
  downloader.append(downloadButton);

  /**
   * Construct a move vid up button
   */
  var moveUp = $('<a>', {
    href: 'javascript:'
  })
  var moveUpButton = $('<i>', {
    class: 'bi bi-arrow-up me-1'
  });
  moveUp.on('click', () => {
    moveVidUp(value);
  });
  moveUp.append(moveUpButton);

  /**
   * Construct a move vid down button
   */
  var moveDown = $('<a>', {
    href: 'javascript:'
  })
  var moveDownButton = $('<i>', {
    class: 'bi bi-arrow-down me-1'
  });
  moveDown.on('click', () => {
    moveVidDown(value);
  });
  moveDown.append(moveDownButton);

  holder.append(deleter);
  holder.append(downloader);
  holder.append(moveUp);
  holder.append(moveDown);
  
  return holder;
}

function moveVidUp(trackid) {
  var jamid = $('#jam').data('id');

  $.ajax({
    method : "PUT",
    url : `/admin/jam/${jamid}/video/${trackid}/up`,
    contentType : "application/json",
    json: true
  }).done(function() {
    $('#vidsTable').bootstrapTable('refresh');
  });
}

function moveVidDown(trackid) {
  var jamid = $('#jam').data('id');

  $.ajax({
    method : "PUT",
    url : `/admin/jam/${jamid}/video/${trackid}/down`,
    contentType : "application/json",
    json: true
  }).done(function() {
    $('#vidsTable').bootstrapTable('refresh');
  });
}

function deleteVid(vidid) {
  var jamid = $('#jam').data('id');
  $.ajax({
		method : "DELETE",
		url : `/admin/jam/${jamid}/vid/${vidid}`,
		contentType : "application/json"
	}).done(function(msg) {
    $('#vidsTable').bootstrapTable('refresh');
	})
}

function reloadVidsSection(id, focus) {
  var jamid = $('#jam').data('id');
  loadScripts(['bootstrapTable'], bootstrapTableLoaded, function() {
    $('#vidsTable').bootstrapTable({
      columns: [
        {field:'num',
          title:'#',
          width: '5',
          sortable: true,
          order: 'desc'},
        {field:'title',
          title:'Title',
          formatter: vidTitleFormatter},
        {field: 'notes',
          title:'Notes',
          formatter: vidNotesFormatter},
        {field: 'id',
          width: '100',
          title: 'Actions',
          formatter: vidActionsFormatter}
      ],
      url: `/admin/jam/${jamid}/vids`,
      pagination: false,
      search: false,
      showRefresh: true,
      showColumns: true,
      iconsPrefix: 'bi',
      buttons: {
        btnSyncTracks: {
          text: 'Sync Video',
          icon: 'bi bi-arrow-repeat',
          event: function() {
            syncMedia('vids');
          },
          attributes: {
            title: 'Synchronize video listing with what has been uploaded'
          } //synctracks attributes
        } //synctracks definition
      } //buttons definition
    }) //bootstrapTable call
  }) //loadScripts call
} //reloadVidsSection

function syncMedia(type) {
  var id = $('#jam').data('id');
  $.ajax({
		method : "POST",
		url : `/admin/jam/${id}/sync/${type}`,
		contentType : "application/json"
	}).done(function(msg) {
    if (type === "tracks") {
      $('#tracksTable').bootstrapTable('refresh');
    } else if (type === "pics") {
      reloadPicsSection(id);
    } else if (type === "vids") {
      $('#vidsTable').bootstrapTable('refresh');
    }
	})
}

function setDefaultPic(picId) {
  var jamid = $('#jam').data('id');

  var toSend = {
    defpic: picId
  };

  $.ajax({
		method : "PUT",
		url : `/admin/jam/${jamid}/defpic`,
		contentType : "application/json",
    json: true,
    data: JSON.stringify(toSend),
    success: function(result) {
      reloadPicsSection(jamid);
    }
  });
}

function deletePic(picId) {
  var jamid = $('#jam').data('id');
  $.ajax({
		method : "DELETE",
		url : `/admin/jam/${jamid}/pic/${picId}`,
    success: function(msg) {
      reloadPicsSection(jamid);
    }
	});
}

function showEditMusicians(id) {
  refreshMusicians(id, musicianControl);
}

function refreshMusicians(id, cb) {
  $.get(`/views/admin/jam/${id}/edit/musicians`, function(musicianView) {
    $('#musicianHolder').html(musicianView);
    if (cb) {
      musicianControl();
    }
  })
}

function musicianControl() {
  $.get(`/views/admin/jam/edit/musicianControl`, function(musicianControl) {
    $('#musicianControl').html(musicianControl);
    var musicianSelectorAutocomplete = new TomSelect('#addmusician', {
        valueField: 'value',
        labelField: 'label',
        searchField: 'label',
        maxItems: 1,
        hideSelected: false,
        create: true,
        load: function(query, cb) {
            $.get(`/api/entity/search/musicians?q=${encodeURIComponent(query)}`).done(function(response) {
              cb(response);
          });
        }
      });

      musicianSelectorAutocomplete.on("focus", function() {
        this.clear(true);
      })

      musicianSelectorAutocomplete.on("change", function(value) {
        this.blur();
      })

      musicianSelectorAutocomplete.on("option_add", function(value) {
        addNewMusician(value);
      })

      $('#clearMusicianButton').on('click', function() {
        musicianSelectorAutocomplete.clear(true);
      }) //clearMusicianLocationButton callback end

      var instrumentSelectorAutocomplete = new TomSelect('#addinstrument', {
        valueField: 'value',
        labelField: 'label',
        searchField: 'label',
        maxItems: 1,
        hideSelected: false,
        create: true,
        load: function(query, cb) {
            $.get(`/api/entity/search/instruments?q=${encodeURIComponent(query)}`).done(function(response) {
              cb(response);
          });
        }
      });

      instrumentSelectorAutocomplete.on("focus", function() {
        this.clear(true);
      })

      instrumentSelectorAutocomplete.on("change", function(value) {
        if (Number.isInteger(Number(value))) {
          var that = this;
          checkAddMusicianForm(that);
        }
      })

      instrumentSelectorAutocomplete.on("option_add", function(value) {
        addNewInstrument(value);
      })

      $('#clearInstrumentButton').on('click', function() {
        instrumentSelectorAutocomplete.clear(true);
      }) //clearInstrumentButton clicked callback end
    })//musician control callback
}

function showEditStaff(id) {
  refreshStaff(id, staffControl);
}

function refreshStaff(id, cb) {
  $.get(`/views/admin/jam/${id}/edit/staff`, function(staffView) {
    $('#staffHolder').html(staffView);
    if (cb) {
      staffControl();
    }
  })
}

function staffControl() {
  $.get(`/views/admin/jam/edit/staffControl`, function(staffControl) {
    $('#staffControl').html(staffControl);
    var staffSelectorAutocomplete = new TomSelect('#addstaff', {
        valueField: 'value',
        labelField: 'label',
        searchField: 'label',
        maxItems: 1,
        hideSelected: false,
        create: true,
        load: function(query, cb) {
            $.get(`/api/entity/search/staff?q=${encodeURIComponent(query)}`).done(function(response) {
              cb(response);
          });
        }
      });

      staffSelectorAutocomplete.on("focus", function() {
        this.clear(true);
      })

      staffSelectorAutocomplete.on("change", function(value) {
        this.blur();
      })

      staffSelectorAutocomplete.on("option_add", function(value) {
        addNewStaff(value);
      })

      $('#clearStaffButton').on('click', function() {
        staffSelectorAutocomplete.clear(true);
      }) //clearStaffLocationButton callback end

      var roleSelectorAutocomplete = new TomSelect('#addrole', {
        valueField: 'value',
        labelField: 'label',
        searchField: 'label',
        maxItems: 1,
        hideSelected: false,
        create: true,
        load: function(query, cb) {
            $.get(`/api/entity/search/roles?q=${encodeURIComponent(query)}`).done(function(response) {
              cb(response);
          });
        }
      });

      roleSelectorAutocomplete.on("focus", function() {
        this.clear(true);
      })

      roleSelectorAutocomplete.on("change", function(value) {
        if (Number.isInteger(Number(value))) {
          var that = this;
          checkAddStaffForm(that);
        }
      })

      roleSelectorAutocomplete.on("option_add", function(value) {
        addNewRole(value);
      })

      $('#clearRoleButton').on('click', function() {
        roleSelectorAutocomplete.clear(true);
      }) //clearInstrumentButton clicked callback end
    })//musician control callback
}

function editJamScriptsLoaded() {
  var tomSelectLoaded = (typeof TomSelect === "function");
  var tempusDominusLoaded = false;
  tempusDominusLoaded = (typeof tempusDominus === "object");
  var dropzoneUploaded = (typeof Dropzone === "function");

  return (tempusDominusLoaded &&
          dropzoneUploaded && tomSelectLoaded);
}

function updateJam() {
  var id = $('#jam').data('id');

  var toSend = {
    date: $('#jamdate').val(),
    title: $('#jamtitle').val(),
    locid: $('#locid').val(),
    bandid: $('#bandid').val(),
    notes: $('#jamnotes').val(),
    private: $('#isJamPrivate').prop('checked')
  };

  $.ajax({
		method : "PUT",
		url : `/admin/jam/${id}`,
		contentType : "application/json",
    json: true,
    data: JSON.stringify(toSend),
  });
}

function editJam(id, options) {
  var opts = options || {};
	if (!opts.skipHash) setHashQuietly(`#edit-jam-${id}`);
	$('.nav-link.active').removeClass('active');
    loadScripts(['tomSelect', 'dropzone', 'tempusDominus'],
      editJamScriptsLoaded, function() {
      $.get(`/views/admin/jam/edit/${id}`, function(view) {
        $('#main').html(view);
        var currentlySetDate = $('#jam').data('date');
        const picker = new tempusDominus.TempusDominus($('#jamdatepicker')[0], {
          defaultDate: new Date(currentlySetDate),
          localization: {
            format: 'MM/dd/yyyy'
          },
          display: {
            buttons: {
              today: true
            },
            components: {
              hours: false,
              minutes: false,
              seconds: false,
              clock: false
            }
          }
        });
        const subscription = picker.subscribe(tempusDominus.Namespace.events.change, (e) => {
          if (e.isValid && ! e.isClear) {
            updateJam();
          } else {
            binkAlert(`Incorrect Date`, `Please select a valid date for the jam`);
          }
        });
        showEditMusicians(id);
        showEditStaff(id);
        reloadTracksSection(id);
        reloadPicsSection(id);
        reloadVidsSection(id);
        reloadDropZone(id);
        $('#deleteJamButton').click(function() {
          deleteJam(id);
        });
        $('#isJamPrivate').click(updateJam);
        $('#jamtitle').change(function (e) {
          //change is the best event
          //not making a request every time you push a letter
          //but changes when you blur or push enter
          //
          //also making sure no requests if the title
          //hasn't actually changed!
          var jamtitle = $(this);
          var thistitle = jamtitle.val();
          if (jamtitle.data('lastone') !== thistitle) {
            jamtitle.data('lastone', thistitle);
            updateJam();
          }
        })

        $('#jamnotes').change(function (e) {
          //change is the best event
          //not making a request every time you push a letter
          //but changes when you blur or push enter
          //
          //also making sure no requests if the title
          //hasn't actually changed!
          var jamnotes = $(this);
          var thesenotes = jamnotes.val();
          if (jamnotes.data('lastone') !== thesenotes) {
            jamnotes.data('lastone', thesenotes);
            updateJam();
          }
        })


        $(window).scrollTop(0);

        //
        // LOCATION ACTIONS
        //
        var jamLocationAutocomplete = new TomSelect('#jamlocation', {
          valueField: 'value',
          labelField: 'label',
          searchField: 'label',
          maxItems: 1,
          hideSelected: false,
          create: true,
          load: function(query, cb) {
              $.get(`/api/entity/search/locations?q=${encodeURIComponent(query)}`).done(function(response) {
                cb(response);
              });
          }
        });

        jamLocationAutocomplete.on("focus", function() {
          this.clear(true);
        })

        jamLocationAutocomplete.on("clear", function() {
          $('#locid').val(-1);
          updateJam();
        })

        jamLocationAutocomplete.on("change", function(value) {
          this.blur();
          if (Number.isInteger(Number(value))) {
            $('#locid').val(value);
            updateJam();
          }
        })

        jamLocationAutocomplete.on("option_add", function(value) {
          addNewLocation(value);
        })

        $('#clearJamLocationButton').on('click', function() {
          jamLocationAutocomplete.clear(true);
        })

        //
        // BAND ACTIONS
        //
        var jamBandAutocomplete = new TomSelect('#jamband', {
          valueField: 'value',
          labelField: 'label',
          searchField: 'label',
          maxItems: 1,
          hideSelected: false,
          create: true,
          load: function(query, cb) {
              $.get(`/api/entity/search/bands?q=${encodeURIComponent(query)}`).done(function(response) {
                cb(response);
              });
          }
        });

        jamBandAutocomplete.on("focus", function() {
          this.clear(true);
        })

        jamBandAutocomplete.on("clear", function() {
          $('#bandid').val(-1);
          updateJam();
        })

        jamBandAutocomplete.on("change", function(value) {
          this.blur();
          if (Number.isInteger(Number(value))) {
            $('#bandid').val(value);
            updateJam();
          } 
        })

        jamBandAutocomplete.on("option_add", function(value) {
          addNewBand(value);
        })

        $('#clearJamBandButton').on('click', function() {
          jamBandAutocomplete.clear(true);
        })

    	}) //retrieved the edit jam view
    }) //edit-jam-specific scripts have loaded
} //editjam(id)

function addNewLocation(item) {
  showConfirmModal(
    `Are you sure you'd like to create the location "${item}" and select it for this jam?`,
  function() {

    $('#confirmModal').modal('hide');
    createEntity("locations", item, function(reply) {
      $('#locid').val(reply.id);
      var control = $('#jamlocation')[0].tomselect;
      control.addOption({
          value: reply.id,
          label: reply.name
      });
      control.setValue(reply.id)
      updateJam();
    });
  })
}

function addNewBand(item) {
  showConfirmModal(
    `Are you sure you'd like to create the band "${item}" and select it for this jam?`,
  function() {
    $('#confirmModal').modal('hide');
    createEntity("bands", item, function(reply) {
      $('#bandid').val(reply.id);
      var control = $('#jamband')[0].tomselect;
      control.addOption({
          value: reply.id,
          label: reply.name
      });
      control.setValue(reply.id)
      updateJam();
    });
  })
}

function reloadPicsSection(jamid) {
  $.get(`/views/admin/jam/${jamid}/edit/pics`, function(view) {
    $('#picsHolder').html(view);
  })
}

function trackActionsFormatter(value, row) {
  var holder = $('<div>');

  /**
   * Construct a play button
   */
  var player = $('<a>', {
    href: 'javascript:'
  })
  var playButton = $('<i>', {
    class: 'bi bi-play me-1'
  });
  player.on('click', () => {
    playImmediately(row.title, row.path);
  });
  player.append(playButton);

  /**
   * Construct the delete button
   */
  var deleter = $('<a>', {
    href: 'javascript:'
  })
  var deleteButton = $('<i>', {
    class: 'bi bi-trash me-1'
  });
  deleter.on('click', () => {
    deleteTrack(value);
  });
  deleter.append(deleteButton);

  /**
   * Construct the download button
   */
  var downloader = $('<a>', {
    href: row.path
  })
  var downloadButton = $('<i>', {
    class: 'bi bi-download me-1'
  });
  downloader.append(downloadButton);

  /**
   * Construct a move track up button
   */
  var moveUp = $('<a>', {
    href: 'javascript:'
  })
  var moveUpButton = $('<i>', {
    class: 'bi bi-arrow-up me-1'
  });
  moveUp.on('click', () => {
    moveTrackUp(value);
  });
  moveUp.append(moveUpButton);

  /**
   * Construct a move track down button
   */
  var moveDown = $('<a>', {
    href: 'javascript:'
  })
  var moveDownButton = $('<i>', {
    class: 'bi bi-arrow-down me-1'
  });
  moveDown.on('click', () => {
    moveTrackDown(value);
  });
  moveDown.append(moveDownButton);
  
  holder.append(player);
  holder.append(deleter);
  holder.append(downloader);
  holder.append(moveUp);
  holder.append(moveDown);
  
  return holder;
}

//TRACK ACTIONS

function moveTrackUp(trackid) {
  var jamid = $('#jam').data('id');

  $.ajax({
    method : "PUT",
    url : `/admin/jam/${jamid}/tracks/${trackid}/up`,
    contentType : "application/json",
    json: true
  }).done(function() {
    $('#tracksTable').bootstrapTable('refresh');
  });
}

function moveTrackDown(trackid) {
  var jamid = $('#jam').data('id');

  $.ajax({
    method : "PUT",
    url : `/admin/jam/${jamid}/tracks/${trackid}/down`,
    contentType : "application/json",
    json: true
  }).done(function() {
    $('#tracksTable').bootstrapTable('refresh');
  });
}

function trackChanged(elementToGetTrackID) {
  var trackid = elementToGetTrackID.data('track-id');
  var jamid = $('#jam').data('id');

  var trackTitleJQ = $(`#track-title-${trackid}`);
  var newTitle = trackTitleJQ.val();

  var trackNotesJQ = $(`#track-notes-${trackid}`);
  var newNotes = trackNotesJQ.val();

  if (trackTitleJQ.data('previousTitle') !== newTitle ||
      trackNotesJQ.data('previousNotes') !== newNotes) {
    trackTitleJQ.data('previousTitle', newTitle);
    trackNotesJQ.data('previousNotes', newNotes);

    var jamid = $('#jam').data('id');
    var toSend = {
      trackid: trackid,
      jamid: jamid,
      title: newTitle,
      notes: newNotes
    };

    $.ajax({
      method : "PUT",
      url : `/admin/jam/${jamid}/track/${trackid}`,
      contentType : "application/json",
      json: true,
      data: JSON.stringify(toSend)
    });
  }
}

function addSetBreak() {
  var id = $('#jam').data('id');
  $.ajax({
		method : "POST",
		url : `/admin/jam/${id}/tracks/setbreak`,
		contentType : "application/json"
	}).done(function(msg) {
    $('#tracksTable').bootstrapTable('refresh');
	})
}

function stripTrackNumbers() {
  var id = $('#jam').data('id');
  $.ajax({
		method : "POST",
		url : `/admin/jam/${id}/stripTrackNumbers`,
		contentType : "application/json"
	}).done(function(msg) {
    $('#tracksTable').bootstrapTable('refresh');
	})
}

function deleteTrack(trackid) {
  var jamid = $('#jam').data('id');
  $.ajax({
		method : "DELETE",
		url : `/admin/jam/${jamid}/tracks/${trackid}`,
		contentType : "application/json"
	}).done(function(msg) {
    $('#tracksTable').bootstrapTable('refresh');
	})
}

//STAFF ACTIONS
function removeStaffRole(staffid, roleid) {
  var id = $('#jam').data('id');
  $.ajax({
		method : "DELETE",
		url : `/admin/jam/${id}/staff/${staffid}/roles/${roleid}`,
    success: function(msg) {
      refreshStaff(id);
    }
	});
}

function removeEntireStaff(staffid) {
  var id = $('#jam').data('id');
  $.ajax({
    method : "DELETE",
    url : `/admin/jam/${id}/staff/${staffid}/all`,
    success: function(msg) {
      refreshStaff(id);
    }
  });
}

function checkAddStaffForm(that) {
  var staffid = $('[name="addstaff"]').val();
  var roleid = $('[name="addrole"]').val();
  if (staffid > 0 && roleid > 0) {
    var id = $('#jam').data('id');
    addStaffToJam(id, staffid, roleid, that);
  }
}

function addStaffToJam(jamid, staffid, roleid, that) {
  var toSend = {
    staffid: staffid,
    roleid: roleid
  }

  $.ajax({
    method : "POST",
    url : `/admin/jam/${jamid}/staff`,
    contentType : "application/json",
    json: true,
    data: JSON.stringify(toSend),
    success: function(msg) {
      refreshStaff(jamid);
      that.clear();
      that.focus();
    }
  });
}

function addNewStaff(item) {
  showConfirmModal(
    `Are you sure you'd like to create the staff member "${item}" and select them for this jam?`,
  function() {
    $('#confirmModal').modal('hide');
    createEntity("staff", item, function(reply) {
      var control = $('#addstaff')[0].tomselect;
      control.addOption({
          value: reply.id,
          label: reply.name
      });
      control.setValue(reply.id)
      checkAddStaffForm();
    });
  })
}

function addNewRole(item) {
  showConfirmModal(
    `Are you sure you'd like to create the role "${item}" and select it for this jam?`,
  function() {
    $('#confirmModal').modal('hide');
    var staffid = $('[name="addstaff"]').val();
    var jamid = $('#jam').data('id');
    createEntity("roles", item, function(reply) {
      if (staffid) {
        addStaffToJam(jamid, staffid, reply.id, $('#addrole')[0].tomselect);
      } else {
        var control = $('#addrole')[0].tomselect;
        control.addOption({
            value: reply.id,
            label: reply.name
        });
        control.setValue(reply.id)
      }
    });
  })
}

//MUSICIAN ACTIONS
function removeMusicianInstrument(musicianid, instrumentid) {
  var id = $('#jam').data('id');
  $.ajax({
		method : "DELETE",
		url : `/admin/jam/${id}/musicians/${musicianid}/instruments/${instrumentid}`,
    success: function(msg) {
      refreshMusicians(id);
    }
	});
}

function removeEntireMusician(musicianid) {
  var id = $('#jam').data('id');
  $.ajax({
    method : "DELETE",
    url : `/admin/jam/${id}/musicians/${musicianid}/all`,
    success: function(msg) {
      refreshMusicians(id);
    }
  });
}

function checkAddMusicianForm(that) {
  var musicianid = $('[name="addmusician"]').val();
  var instrumentid = $('[name="addinstrument"]').val();
  if (musicianid > 0 && instrumentid > 0) {
    var id = $('#jam').data('id');
    addMusicianToJam(id, musicianid, instrumentid, that);
  }
}

function addMusicianToJam(jamid, musicianid, instrumentid, that) {
  var toSend = {
    musicianid: musicianid,
    instrumentid: instrumentid
  }

  $.ajax({
    method : "POST",
    url : `/admin/jam/${jamid}/musicians`,
    contentType : "application/json",
    json: true,
    data: JSON.stringify(toSend),
    success: function(msg) {
      refreshMusicians(jamid);
      that.clear();
      that.focus();
    }
  });
}

function addNewMusician(item) {
  showConfirmModal(
    `Are you sure you'd like to create the musician "${item}" and select them for this jam?`,
  function() {
    $('#confirmModal').modal('hide');
    createEntity("musicians", item, function(reply) {
      var control = $('#addmusician')[0].tomselect;
      control.addOption({
          value: reply.id,
          label: reply.name
      });
      control.setValue(reply.id)
      checkAddMusicianForm();
    });
  })
}

function addNewInstrument(item) {
  showConfirmModal(
    `Are you sure you'd like to create the instrument "${item}" and select it for this jam?`,
  function() {
    $('#confirmModal').modal('hide');
    var musicianid = $('[name="addmusician"]').val();
    var jamid = $('#jam').data('id');
    createEntity("instruments", item, function(reply) {
      if (musicianid) {
        addMusicianToJam(jamid, musicianid, reply.id, $('#addinstrument')[0].tomselect);
      } else {
        var control = $('#addinstrument')[0].tomselect;
        control.addOption({
            value: reply.id,
            label: reply.name
        });
        control.setValue(reply.id)
      }
    });
  })
}

function createEntity(type, incomingName, callback) {
  var toSend = {
    name: incomingName
  }

  $.ajax({
    method : "POST",
    url : `/admin/entity/${type}`,
    contentType : "application/json",
    json: true,
    data: JSON.stringify(toSend),
    success: function(msg) {
      callback(msg);
    }
  });
}

function showConfirmModal(message, yesFunction) {
  $.get("/views/admin/confirmModal").done(function(view) {
    $('#main').append(view);
    $('#confirm-text').text(message)
    $('#yesButton').off();
    $('#yesButton').click(function() {
      $('#yesButton').blur();
      if (yesFunction) {
        yesFunction();
      }
    })
    $('#noButton').click(function() {
      $('#noButton').blur();
    })
    $('#confirmModal').modal('show', { keyboard:true});
  }) //get the confirmation modal
}


function closeEditJam() {
  var id = $('#jam').data('id');
  loadJam(id);
}

function mapLocation(coordinates) {
	var myMap = new google.maps.Map($('#map-canvas')[0], {
    center: {
      lat: parseFloat(coordinates.lat),
      lng: parseFloat(coordinates.lon)
    },
    zoom: 9,
    mapId: 'singleJamLocationMap',
    zoomControl: true,
    fullscreenControl: false
  });

  var marker = new google.maps.marker.AdvancedMarkerElement({
		position : {
      lat: parseFloat(coordinates.lat),
      lng: parseFloat(coordinates.lon)
    },
		map: myMap,
		title: location.name
	});
}
