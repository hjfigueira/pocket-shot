Feature: 3D dice
  As a player
  I want to roll my dice as physical dice on the sheet
  So that the roll feels like throwing dice on a table

  The bottom menu button is a cog. The menu holds a "3D dice" toggle ("Dados 3D" in Portuguese)
  with the hint "Selecting shows 3D dice." ("Ao selecionar, mostra dados 3D."). The choice is kept
  on this device. Narrators do not roll, so their menu has no toggle.
  When the toggle is on and a player picks the two attributes to roll, their 3D dice appear on a
  glass layer over the sheet: two per attribute above 0 and the luck die, each group in its own
  colour. Moving the device throws them around for as long as it moves. They bounce off the edges
  of the screen and never leave it. After 1 second of stillness the faces that point up are the
  roll, shown to the player and broadcast to the room.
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
    And in Portuguese "Dados 3D" with the hint "Ao selecionar, mostra dados 3D."

  Scenario: Narrators have no toggle
    When narrator "Rui" opens the menu
    Then he does not see the "3D dice" toggle

  Scenario: The choice is kept on the device
    When I turn the "3D dice" toggle on
    Then the choice is saved on this device
    And it stays on when I open the room again

  Scenario: With 3D dice on, picking two attributes shows the dice
    Given the "3D dice" toggle is on
    When I pick "Recollection" and then "Acuity" to roll
    Then two dice for each attribute and the luck die appear over the sheet at rest
    And I see "Shake to roll" and a "Roll" button
    And the roll has not been sent yet

  Scenario: The dice roll for as long as the device moves
    Given the dice are at rest
    When I shake the device
    Then the dice tumble and I see "Rolling…"
    And they keep moving until I stop
    And the arc of my hand does not hold them at the top of the screen

  Scenario: The dice roll to the side the device is tilted to
    Given the dice were thrown
    When I hold the device with one side lower than the other
    Then the dice roll towards the lower side and come to rest there

  Scenario: The dice stay on the screen
    When the dice are thrown
    Then they bounce off the edges of the screen
    And every die is fully visible at all times, also after I turn the device

  Scenario: The result shows after 1 second of stillness
    Given the dice were thrown
    When the dice and the device have been still for 1 second
    Then the result shows the faces that point up
    And the room gets the same result, also in its roll history
    When I tap the result
    Then the dice disappear

  Scenario: Moving again restarts the wait
    Given the dice have been still for less than 1 second
    When I shake the device
    Then no result shows until they have been still for 1 second again

  Scenario: The luck die shows a 1
    When the luck die lands on 1
    Then only the luck die is thrown again
    And the result shows all its values

  Scenario: The Roll button rolls without motion
    Given a device without an accelerometer, or one where I refused motion access
    When I press "Roll"
    Then the dice are thrown and the result shows after 1 second of stillness

  Scenario: Closing the dice before the throw, or losing the connection
    When I close the dice before throwing them
    Then nothing is rolled
    When the dice settle while the device is offline
    Then I see that I am offline and the room gets no roll

  Scenario: The server refuses impossible dice
    When a device sends a wrong number of dice or a value outside 1 to 6
    Then the server refuses the roll and the room sees nothing

  Scenario: With 3D dice off, picking two attributes rolls as before
    Given the "3D dice" toggle is off
    When I pick "Recollection" and then "Acuity" to roll
    Then no dice overlay appears
    And the roll is broadcast to the room immediately