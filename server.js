const path				= require('path');
const express 			= require('express');
const session 			= require('express-session');
const app 				= express();
const mysql				= require('mysql2');
const async				= require('async');
const bodyParser 		= require('body-parser');
const pug				= require('pug');
const Processing 		= require("./lib/processing.js");
const BINKS3			= require("./lib/binks3.js");
const api				= require("./lib/api.js");
const compat			= require("./lib/compat.js");
const adminapi			= require("./lib/adminapi.js");
const views				= require("./lib/views.js");
const podcastFeed		= require("./lib/podcastFeed.js");
const makeLogger  		= require("./lib/loggerFactory.js");
const scriptHolders		= require('./lib/scriptHolders.js');
const helmet 			= require('helmet');
//the NPM MySQL session store has been abandoned.
//the other options mostly use ORMs and a lot more code.
//i wrote my own.
const MySQLStore 		= require('./lib/express-mysql-session');

var settings = require('./settings');

settings.mysql.multipleStatements = true;

const logger = makeLogger(path.basename(__filename));

Processing.testSQL(function(err) {
	if (err) {
		logger.error(`There was an error connecting to the backend database. BINK will now exit.`);
		process.exit(1);
	} else {
		logger.info(`Successfully connected to the backend database.`);
	}
})

BINKS3.testConnection(function(err, result) {
	if (err) {
		logger.error(`There was an error connecting to BINK's Media Bucket! Some functions may not work properly...`);
	} else {
		logger.info(`Successfully connected to BINK's Media Bucket!`);
	}
})

app.set('trust proxy', 1) // trust first proxy

const pool = mysql.createPool(settings.mysql);

var sessionstore = new MySQLStore(pool);

app.use(session({
	secret: settings.session_secret,
	resave: false,
	store: sessionstore,
	saveUninitialized: true,
	cookie: settings.cookie
}))

const webLogger = makeLogger('req');
app.use(function(req, res, next) {
	webLogger.info(`${req.method} ${req.path}`)
	next();
});

app.use(helmet({
	contentSecurityPolicy: {
		directives: {
			"script-src": ["'self'", "cdnjs.cloudflare.com", "unpkg.com", "maps.googleapis.com", "cdn.jsdelivr.net", "'unsafe-inline'", "'unsafe-eval'"],
			"style-src": ["'self'", "cdnjs.cloudflare.com", "maps.googleapis.com", "fonts.googleapis.com", "cdn.jsdelivr.net", "'unsafe-inline'"],
			"font-src": ["'self'", "fonts.gstatic.com", "cdnjs.cloudflare.com", "cdn.jsdelivr.net"],
			"img-src": ["'self'", "maps.gstatic.com", "maps.googleapis.com", "data:", "s3.amazonaws.com", "'unsafe-inline'"],
			"connect-src": ["'self'", "cdnjs.cloudflare.com", "maps.googleapis.com", "cdn.jsdelivr.net", "unpkg.com", "places.googleapis.com"],
			"media-src": ["s3.amazonaws.com"],
			"script-src-attr": ["'unsafe-inline'"]
		}
	}
}));

app.use('/robots.txt', function (req, res, next) {
    res.type('text/plain')
    res.send("User-agent: *\nDisallow: /");
});

app.use(express.static(__dirname + '/public'));
app.use(bodyParser.json());
app.set('view engine','pug');

app.use(api);
app.use(adminapi);
app.use(views);
app.use(podcastFeed);
app.use(compat);
app.use(scriptHolders);

var server = app.listen(process.env.PORT || 3001, function () {

  var host = server.address().address
  var port = server.address().port

  logger.info(`BINK.js is up and listening on port ${port}...`);

})
