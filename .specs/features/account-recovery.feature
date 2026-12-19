Feature: Recover a character with a key
  As anyone in a room, player or narrator
  I want to scan my recovery key on any device
  So that I come back as myself instead of starting over

  Scanning a recovery key opens the room directly as the member the key belongs to,
  with that member's role and the name stored in the room.
  A key that no longer works never creates a new character by itself: everyone sees the same text,
  "This key is no longer valid.", with a "Join as a new character" button, and the device forgets that key.
  Coming back with a key never counts against the room's player or narrator limit.
  A printed key or recovery link works once. Opening it moves the character to the new device:
  the device gets a new key and shows it to print, and the old printout and every other device of
  that character stop working with "This key is no longer valid.".
  Opening a key that this device already holds is an ordinary return and changes nothing.
  Nothing is used up until the device actually enters the room.
  Anyone with the room code can still join as a new character.

  Background:
    Given a room "ABCD2345" with narrator "Rui"
    And a player character "Ana" with a filled sheet
    And I hold the current recovery key of "Ana"

  Scenario: Recovering on a new device
    Given a phone that has never opened the app
    When I scan the recovery key of "Ana" with the phone's camera
    Then I am in room "ABCD2345" as "Ana"
    And I see the sheet of "Ana" as it was
    And the key is no longer visible in the address bar
    And when I open room "ABCD2345" on this phone later, I am "Ana" again without scanning

  Scenario: Recovering shows a new key to print
    Given a phone that has never opened the app
    When I scan the recovery key of "Ana"
    Then I see the "Your recovery key" screen with a QR code that differs from my printout
    And it warns "Don't share this QR code. This is your recovery key: print it and keep it safe."
    And it says that my old printout no longer works
    When I close it
    Then I am in room "ABCD2345" as "Ana"

  Scenario: A printed key works only once
    Given I recovered "Ana" on my new phone with my printout
    When someone scans the same printout on another device
    Then they see "This key is no longer valid." with a "Join as a new character" button
    And my new phone stays in the room as "Ana"

  Scenario: Recovering moves the character to the new device
    Given "Ana" is open on my phone
    When I scan the recovery key of "Ana" on my tablet
    Then my tablet is in room "ABCD2345" as "Ana"
    And my phone leaves the room and shows "This key is no longer valid." with a "Join as a new character" button
    And my phone no longer holds a key for "Ana"

  Scenario: Someone using a stolen printout cuts the owner off visibly
    Given "Ana" is open on my phone
    And someone else has a copy of my printout
    When they scan it on their device
    Then they are in room "ABCD2345" as "Ana"
    And my phone shows "This key is no longer valid."
    And narrator "Rui" can still give "Ana" a new key that cuts the other device off

  Scenario: Opening my own key on the device that already holds it changes nothing
    Given "Ana" is open on my phone with the key of my printout
    When I scan my printout with the same phone
    Then I am in room "ABCD2345" as "Ana"
    And I do not see the "Your recovery key" screen
    And my printout still works
    And my other tabs of "Ana" on this phone stay in the room

  Scenario: Recovering after clearing the app data
    Given I played "Ana" on this device and then cleared the app data
    When I scan the recovery key of "Ana"
    Then I am in room "ABCD2345" as "Ana" with her sheet

  Scenario: Recovering as a narrator who is not the room's creator
    Given narrator "Rui" printed their recovery key
    And "Rui" is not the room's creator
    And "Rui" lost their phone
    When "Rui" scans their recovery key on a new phone
    Then "Rui" is in room "ABCD2345" as narrator without a narrator link
    And "Rui" sees the "Your recovery key" screen with a new key
    And "Rui" sees every player's sheet
    And the printout of "Rui" no longer works

  Scenario: Recovering uses the name stored in the room
    Given this device last used the name "Aninha"
    When I scan the recovery key of "Ana"
    Then I am in room "ABCD2345" as "Ana"

  Scenario Outline: Recovering works even when the room is full
    Given room "ABCD2345" has as many <members> as it allows, including "<name>"
    When I scan the recovery key of "<name>" on a new device
    Then I am in room "ABCD2345" as "<name>"
    And the room is not reported as full

    Examples:
      | members   | name |
      | players   | Ana  |
      | narrators | Rui  |

  Scenario: The device is already someone else of the same role in that room
    Given this device plays character "Bruno" in room "ABCD2345"
    When I scan the recovery key of "Ana"
    Then I am asked whether to switch from "Bruno" to "Ana"
    When I choose "Switch"
    Then I am in room "ABCD2345" as "Ana"
    And I see the sheet of "Ana" as it is in the room, not the sheet of "Bruno"
    And I see the "Your recovery key" screen with a new key for "Ana"
    And "Bruno" still exists in the room
    And when I open room "ABCD2345" on this device later, I am "Ana"

  Scenario: Declining to switch
    Given this device plays character "Bruno" in room "ABCD2345"
    When I scan the recovery key of "Ana"
    And I choose "Cancel"
    Then I stay in room "ABCD2345" as "Bruno"
    And when I open room "ABCD2345" on this device later, I am "Bruno"
    And the recovery key of "Ana" still works
    And every device that has "Ana" open stays in the room

  Scenario: A device can be a player and a narrator of the same room
    Given this device is narrator "Rui" in room "ABCD2345"
    When I scan the recovery key of "Ana"
    Then I am not asked whether to switch
    And I am in room "ABCD2345" as "Ana"
    And this device can still open room "ABCD2345" as narrator "Rui"

  Scenario Outline: A key that no longer works
    Given <what happened>
    When I scan that key
    Then I see "This key is no longer valid." with a "Join as a new character" button
    And no new character is created in room "ABCD2345"
    And this device does not keep that key

    Examples:
      | what happened                                       |
      | a new key was created for "Ana" after my printout   |
      | my printout was already used to recover "Ana"       |
      | the narrator revoked the access of "Ana"            |
      | the narrator deleted character "Ana"                |
      | I hold a made-up key for room "ABCD2345"            |
      | narrator "Rui" created a new key after his printout |

  Scenario Outline: The key saved on this device stops working
    Given this device played "Ana" and then <what happened>
    When I open room "ABCD2345" on this device
    Then I see "This key is no longer valid." with a "Join as a new character" button
    And no new character is created until I press it

    Examples:
      | what happened                                                   |
      | the narrator revoked her access                                 |
      | a new key for "Ana" was made on another device                  |
      | "Ana" was recovered with her printout on another device         |
      | the narrator deleted her character while this device was closed |

  Scenario: Joining as a new character after a key stopped working
    Given I see "This key is no longer valid." with a "Join as a new character" button for room "ABCD2345"
    When I press "Join as a new character" with the name "Ana"
    Then a new character "Ana" with an empty sheet joins room "ABCD2345"
    And I see the "Your recovery key" screen with a new key

  Scenario: A narrator whose key stopped working sees the same text
    Given this device was narrator "Rui" and "Rui" created a new key on another device
    When I open room "ABCD2345" on this device as narrator
    Then I see "This key is no longer valid." with a "Join as a new character" button
    When I press "Join as a new character" without a narrator link
    Then I see "To join as narrator, use the narrator link another narrator of this room made."
    And no new narrator is created

  Scenario: A narrator who lost their key comes back through a narrator link
    Given narrator "Bia" lost her phone and has no printout
    When "Bia" opens a new narrator link of room "ABCD2345" made by "Rui"
    Then "Bia" joins room "ABCD2345" as a new narrator
    And her old narrator entry is still listed in the room

  Scenario: A player's key cannot make someone a narrator
    When someone tries to join room "ABCD2345" as narrator with the key of "Ana"
    Then they see "This key is no longer valid."
    And no narrator is created
    And "Ana" stays a player

  Scenario: The room no longer exists
    Given room "ABCD2345" was deleted for being inactive
    When I scan the recovery key of "Ana"
    Then I see "Room not found. Check the code."

  Scenario: Guessing keys is blocked
    Given someone tried many wrong keys for room "ABCD2345" from the same network in a short time
    When they try another wrong key from that network
    Then they see "Too many actions. Wait a moment."
    And they are not told whether room "ABCD2345" exists
    And after a while their attempts are accepted again

  Scenario: A blocked network cannot join as a new character for a while
    Given someone tried many wrong keys from the café Wi-Fi in a short time
    When someone on the café Wi-Fi joins room "ABCD2345" as a new player named "Caio"
    Then they see "Too many actions. Wait a moment."
    And no new character is created

  Scenario Outline: A real key still works from a network blocked for wrong keys
    Given someone tried many wrong keys from the café Wi-Fi in a short time
    And I am on the café Wi-Fi
    When I <action>
    Then I am in room "ABCD2345" as "<name>"

    Examples:
      | action                                                     | name |
      | open room "ABCD2345" on my phone that already plays "Ana"  | Ana  |
      | scan the recovery key of "Ana" on a new phone              | Ana  |
      | open room "ABCD2345" on my tablet as narrator "Rui"        | Rui  |

  Scenario: A stale tab never forgets the key of the character this device plays now
    Given this phone had "Bruno" open in a tab that stayed open
    And in another tab I switched this phone to "Ana" with her recovery key
    When the narrator deletes character "Bruno"
    Then the old tab shows "The narrator removed you from the room."
    And when I open room "ABCD2345" on this phone later, I am "Ana"

  Scenario: Unsent sheet changes of one character are never sent as another character's sheet
    Given this phone had "Bruno" open in a tab that lost its connection
    And I changed the notes of "Bruno" in that tab to "Owes Rui a favour" while it was offline
    And in another tab I switched this phone to "Ana" with her recovery key
    When the old tab gets its connection back
    Then the notes of "Ana" in the room do not say "Owes Rui a favour"
    And every device that shows "Ana" keeps her sheet as it was
