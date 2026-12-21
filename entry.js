'use strict';
// Only navigate to the user's own loopback service. Never transfer content to a query string.
if(location.origin!=='http://127.0.0.1:18762'&&location.hash==='#full'){
 location.replace('http://127.0.0.1:18762/');
}
