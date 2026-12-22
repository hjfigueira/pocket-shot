# Debt: a wrong User ID on the home screen

## A wrong User ID entered twice is taken by the device (low, open)

The first try makes a stray character with that ID. The second try finds that character, so the device takes the ID as
its own. A device that already had a User ID loses it this way, unless it was written down. This was already so before
this feature (ADR 02.07).

- Fixed here: the device no longer saves the stand-in name "Player".
- Way out for the user: replace the User ID on the home screen with the right one and join its room.
- Not fixed in the client: after a reload it cannot tell a stray from a real character that has no sheet yet, and
  remembering wrong IDs would store another person's ID.
- Proper fix: the server does not make a character for a typed ID it does not know, or marks it as a stray in `joined`.
