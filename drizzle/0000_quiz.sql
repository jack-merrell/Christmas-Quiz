CREATE TABLE rooms(code TEXT PRIMARY KEY,host TEXT,step INTEGER DEFAULT -1,created INTEGER);
--> statement-breakpoint
CREATE TABLE players(room TEXT,id TEXT,name TEXT COLLATE NOCASE,PRIMARY KEY(room,id),UNIQUE(room,name));
--> statement-breakpoint
CREATE TABLE picks(room TEXT,id TEXT,n INTEGER,a INTEGER,PRIMARY KEY(room,id,n));
