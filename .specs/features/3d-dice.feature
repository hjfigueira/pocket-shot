Feature: 3D dice
  As a player
  I want to roll my dice as physical dice on the sheet
  So that the roll feels like throwing dice on a table

  The bottom menu button is a cog. The menu holds a "3D dice" toggle ("Dados 3D" in Portuguese)
  with the hint "Selecting shows 3D dice." ("Ao selecionar, mostra dados 3D."). The choice is kept
  on this device. Narrators do not roll, so their menu has no toggle.
  When the toggle is on and a player picks the two attributes to roll, five 3D dice appear on a
  glass layer over the sheet, at rest. Shaking the device spins the dice; when the shaking stops,
  the dice settle on their faces and the roll is broadcast to the room like a classic roll.
  A "Roll" button rolls without motion, for devices without an accelerometer.
  When the toggle is off, picking the attributes rolls as before, with no dice overlay.
  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"
    And a player character "Ana" in that room
    And "Ana" is open on my phone

  Scenario: The menu button is a cog
    When I open the room
    Then the bottom menu button shows a cog
    When I click it
    Then the menu opens

  Scenario: The 3D dice toggle is in the menu
    When I open the menu
    Then I see the "3D dice" toggle with the hint "Selecting shows 3D dice."

  Scenario: Narrators have no toggle
    When narrator "Rui" opens the menu
    Then he does not see the "3D dice" toggle

  Scenario: The toggle in Portuguese
    Given the app language is Portuguese
    When I open the menu
    Then I see the "Dados 3D" toggle with the hint "Ao selecionar, mostra dados 3D."

  Scenario: The choice is kept on the device
    When I turn the "3D dice" toggle on
    Then the choice is saved on this device
    And it stays on when I open the room again

  Scenario: With 3D dice on, picking two attributes shows the dice
    Given the "3D dice" toggle is on
    When I pick "Recollection" and then "Acuity" to roll
    Then five 3D dice appear over the sheet at rest
    And I see "Shake to roll" and a "Roll" button
    And the roll has not been sent yet

  Scenario: Shaking the device rolls the dice
    Given the five dice are at rest
    When I shake the device
    Then the dice spin
    And I see "Rolling…"
    When I stop shaking
    Then the dice settle on their faces
    And the roll is broadcast to the room like a classic roll
    And the dice disappear

  Scenario: The Roll button rolls without motion
    Given the five dice are at rest on a device without an accelerometer
    When I press "Roll"
    Then the dice spin and settle on their faces
    And the roll is broadcast to the room like a classic roll
    And the dice disappear

  Scenario: The roll shows in the room as usual
    Given the dice rolled with "Recollection" and "Acuity"
    Then the roll card shows both attributes, their dice and the luck die
    And the roll is in the room's roll history

  Scenario: With 3D dice off, picking two attributes rolls as before
    Given the "3D dice" toggle is off
    When I pick "Recollection" and then "Acuity" to roll
    Then no dice overlay appears
    And the roll is broadcast to the room immediately