# https://just.systems

help:
	just -l -u

install:
	deno install -c ./deno.json -A -g -f -n gogreen ./main.ts
