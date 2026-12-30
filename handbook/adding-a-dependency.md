# Adding a dependency

Every package is code you now own. Add one only when the reuse map and the standard library have no answer and writing it yourself would mean more than a small function.

Find out, from the source and not from memory:

1. **Problem**: what it solves that nothing in `reuse.json` does.
2. **License**: read the file in its repository. Permissive (MIT, Apache-2.0, BSD, ISC) is fine; anything else needs the owner.
3. **Upkeep**: a release within a year, answered issues, more than one maintainer or a very small scope.
4. **Weight**: what it pulls in with it.
5. **Version**: the current stable one, from the registry.

Then make two changes. First `reuse.json` alone, for the owner to approve. After that the feature that installs and uses the package, with the lockfile.
