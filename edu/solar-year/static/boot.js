// Runs before first paint: sets the document language so no wrong-language text shows.
// A language chosen in a shared link wins over the stored preference; the default is Czech.
(function () {
	var lang = 'cs';
	function valid(v) {
		return v === 'cs' || v === 'en';
	}
	try {
		var prefs = JSON.parse(localStorage.getItem('solar-year:prefs') || 'null');
		if (prefs && valid(prefs.lang)) lang = prefs.lang;
	} catch (e) {
		// unreadable storage or prefs: keep the default
	}
	try {
		var hash = location.hash;
		if (hash.indexOf('#v1=') === 0) {
			var b64 = hash.slice(4).replace(/-/g, '+').replace(/_/g, '/');
			var link = JSON.parse(atob(b64));
			if (link && valid(link.lang)) lang = link.lang;
		}
	} catch (e) {
		// malformed fragment: the app reports it after mount
	}
	document.documentElement.lang = lang;
})();
