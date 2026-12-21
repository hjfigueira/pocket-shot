Feature: A new player's character sheet
  As a player who joins a room with a new character
  I want my sheet to open at once
  So that I can play without another step, but am warned when the room did not find the character I expected

  A player who joins without a sheet gets an empty one with their name, shown straight away.
  Only where the room says "Your character in this room was not found." (see "One User ID in every room") is no sheet
  made: the player sees that notice and the button "Create my character sheet" ("Criar minha ficha") where the sheet
  would be, and their attribute rolls are off until they press it.
  Narrators see a player without a sheet as "No sheet yet" ("Sem ficha ainda").
  Rolls from a player without a sheet are refused by the room, whatever the device sends.
  Characters that already have a sheet are not affected.
  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"

  Scenario: A new player's sheet opens on joining
    When I join room "ABCD2345" as a new player named "Ana"
    Then I see an empty sheet with the name "Ana"
    And I do not see the "Create my character sheet" button
    And I can pick attributes to roll
    And narrator "Rui" sees the sheet of "Ana" without reloading

  Scenario: The sheet is kept in the room
    Given I joined room "ABCD2345" as "Ana" and wrote "Lost a sister" in the notes
    When I open room "ABCD2345" again later
    Then I see my sheet with "Lost a sister" in the notes

  Scenario: A character that never got a sheet gets one the next time
    Given my character "Ana" is in room "ABCD2345" without a sheet
    When I open room "ABCD2345" again
    Then I see an empty sheet with the name "Ana"

  Scenario: Losing the connection right after joining makes no second sheet
    Given I joined room "ABCD2345" as "Ana" and my sheet opened
    When my connection drops, I write "Lost a sister" in the notes and the connection comes back
    Then I see the same sheet with "Lost a sister" in the notes

  Scenario: Another tab or device shows the sheet that is already there
    Given "Ana" is open in room "ABCD2345" on my phone with "Lost a sister" in the notes
    When I open room "ABCD2345" as "Ana" in a second tab or on my tablet
    Then I see the sheet with "Lost a sister" in the notes

  Scenario: Where my character was not found I see the button, not a sheet
    Given this device played "Ana" in room "ABCD2345" and narrator "Rui" deleted her with her filled sheet
    When I open room "ABCD2345" from Recent rooms
    Then a new character "Ana" joins room "ABCD2345"
    And I see "Your character in this room was not found." and the "Create my character sheet" button
    And I see no sheet, not her old one either, also after my connection drops and comes back
    And I can open "Room rolls" and see the rolls of the others
    And I cannot pick attributes to roll
    And narrator "Rui" sees "Ana" marked "No sheet yet"

  Scenario: Creating the sheet with the button
    Given I see the "Create my character sheet" button in room "ABCD2345" as "Ana"
    When I press it
    Then I see an empty sheet with the name "Ana" and no button
    And I can pick attributes to roll
    And narrator "Rui" sees the sheet of "Ana" without reloading

  Scenario: The button and "No sheet yet" in Portuguese
    Given the app language is Portuguese
    And room "ABCD2345" did not find the character "Ana" my device expected
    Then I see the "Criar minha ficha" button
    And narrator "Rui" sees "Ana" marked "Sem ficha ainda"

  Scenario: The room refuses a roll from a player without a sheet
    Given "Ana" is in room "ABCD2345" without a sheet
    When a device of "Ana" sends a roll anyway, for example a tab loaded before this change
    Then no roll of "Ana" appears in "Room rolls"

  Scenario: Narrators have no sheet and no button
    When I join room "ABCD2345" through a narrator link as "Caio"
    Then I see no sheet of my own and no "Create my character sheet" button
