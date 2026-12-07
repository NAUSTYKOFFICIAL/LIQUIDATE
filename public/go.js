// Setup QR codes for apps point at LiquiDate with ?app=<package>: send the phone that scanned to its own app store. Only known apps redirect.
(function(){
  var p = (location.search.match(/[?&]app=([\w.]+)/) || [])[1];
  var I = {"com.ebay.mobile": "282614216", "com.reverb.app": "674604876", "com.facebook.katana": "284882215", "com.google.android.gm": "422689480"};
  if (!p || !I[p]) return;
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  location.replace(ios ? "https://apps.apple.com/app/id" + I[p] : "https://play.google.com/store/apps/details?id=" + p);
})();
