Feature: Recover a character with a User ID
  As anyone in a room, player or narrator
  I want to enter my User ID on any device
  So that I come back as myself instead of starting over

  "Entering a User ID for a room" means typing the room code and the ID on the home screen and pressing "Join".
  Entering a User ID opens the room as the member the ID belongs to,
  with that member's role and the name stored in the room.
  An ID that no longer works never creates a new character by itself: everyone sees the same text,
  "This key is no longer valid.", with a "Join as a new character" button, and the device forgets that ID.
  Coming back with a User ID never counts against the room's player or narrator limit.
  Recovering with a typed User ID works once. It moves the character to the new device:
  the device gets a new User ID and shows it to write down, and the old ID and every other device of
  that character stop working with "This key is no longer valid.".
  Entering the User ID that this device already holds is an ordinary return and changes nothing.
  Nothing is used up until the device actually enters the room.
  The app makes no recovery links. An old recovery link (a printed QR code from before User IDs) only fills
  the home screen; the user still presses "Join".
  Anyone with the room code can still join as a new character.

  Background:
    Given a room "ABCD2345" with narrator "Rui"
    And a player character "Ana" with a filled sheet
    And I wrote down the current User ID of "Ana"

  Scenario: Recovering on a new device
    Given a phone that has never opened the app
    When I enter the User ID of "Ana" for room "ABCD2345"
    Then I am in room "ABCD2345" as "Ana"
    And I see the sheet of "Ana" as it was
    And when I open room "ABCD2345" on this phone later, I am "Ana" again without typing

  Scenario: Recovering shows a new User ID to write down
    Given a phone that has never opened the app
    When I enter the User ID of "Ana" for room "ABCD2345"
    Then I see the "Your recovery key" screen with a User ID different from the one I wrote down
    And it says "This is a new User ID. Your old one no longer works."
    And it warns "Don't share your User ID. It is your recovery key for this room: write it down and keep it safe."
    When I press "Close"
    Then I am in room "ABCD2345" as "Ana"

  Scenario: Recovering in Portuguese
    Given the app language is Portuguese
    And a phone that has never opened the app
    When I enter the User ID of "Ana" for room "ABCD2345"
    Then the recovery key screen says "Este é um novo ID do usuário. O antigo não funciona mais."

  Scenario: A typed User ID works only once
    Given I recovered "Ana" on my new phone with the User ID I wrote down
    When someone enters the same User ID for room "ABCD2345" on another device
    Then they see "This key is no longer valid." with a "Join as a new character" button
    And my new phone stays in the room as "Ana"

  Scenario: Recovering moves the character to the new device
    Given "Ana" is open on my phone
    When I enter the User ID of "Ana" for room "ABCD2345" on my tablet
    Then my tablet is in room "ABCD2345" as "Ana"
    And my phone leaves the room and shows "This key is no longer valid." with a "Join as a new character" button
    And my phone no longer holds a User ID for "Ana"

  Scenario: Someone using a copied User ID cuts the owner off visibly
    Given "Ana" is open on my phone
    And someone else has a copy of the User ID of "Ana"
    When they enter it for room "ABCD2345" on their device
    Then they are in room "ABCD2345" as "Ana"
    And my phone shows "This key is no longer valid."
    And narrator "Rui" can still give "Ana" a new User ID that cuts the other device off

  Scenario: Entering my own User ID on the device that already holds it changes nothing
    Given "Ana" is open on my phone with the User ID I wrote down
    When I enter that same User ID for room "ABCD2345" on the same phone
    Then I am in room "ABCD2345" as "Ana"
    And I do not see the "Your recovery key" screen
    And the User ID I wrote down still works
    And my other tabs of "Ana" on this phone stay in the room

  Scenario: Recovering after clearing the app data
    Given I played "Ana" on this device and then cleared the app data
    When I enter the User ID of "Ana" for room "ABCD2345"
    Then I am in room "ABCD2345" as "Ana" with her sheet

  Scenario: Recovering as a narrator who is not the room's creator
    Given narrator "Rui" wrote down their User ID
    And "Rui" is not the room's creator
    And "Rui" lost their phone
    When "Rui" enters their User ID for room "ABCD2345" on a new phone
    Then "Rui" is in room "ABCD2345" as narrator without a narrator link
    And "Rui" sees the "Your recovery key" screen with a new User ID
    And "Rui" sees every player's sheet
    And the User ID "Rui" wrote down no longer works

  Scenario: Recovering uses the name stored in the room
    Given this device last used the name "Aninha"
    When I enter the User ID of "Ana" for room "ABCD2345"
    Then I am in room "ABCD2345" as "Ana"

  Scenario Outline: Recovering works even when the room is full
    Given room "ABCD2345" has as many <members> as it allows, including "<name>"
    When I enter the User ID of "<name>" for room "ABCD2345" on a new device
    Then I am in room "ABCD2345" as "<name>"
    And the room is not reported as full

    Examples:
      | members   | name |
      | players   | Ana  |
      | narrators | Rui  |

  Scenario: The device is already someone else of the same role in that room
    Given this device plays character "Bruno" in room "ABCD2345"
    When I replace the User ID of "Bruno" in the home screen field with the User ID of "Ana" and press "Join"
    Then I am asked "This device is already Bruno in this room. Switch to Ana?"
    When I choose "Switch"
    Then I am in room "ABCD2345" as "Ana"
    And I see the sheet of "Ana" as it is in the room, not the sheet of "Bruno"
    And I see the "Your recovery key" screen with a new User ID for "Ana"
    And "Bruno" still exists in the room
    And when I open room "ABCD2345" on this device later, I am "Ana"

  Scenario: Declining to switch
    Given this device plays character "Bruno" in room "ABCD2345"
    When I replace the User ID of "Bruno" in the home screen field with the User ID of "Ana" and press "Join"
    And I choose "Cancel"
    Then I stay in room "ABCD2345" as "Bruno"
    And when I open room "ABCD2345" on this device later, I am "Bruno"
    And the User ID of "Ana" still works
    And every device that has "Ana" open stays in the room

  Scenario: A device can be a player and a narrator of the same room
    Given this device is narrator "Rui" in room "ABCD2345"
    When I choose "Player" on the home screen and enter the User ID of "Ana" for room "ABCD2345"
    Then I am not asked whether to switch
    And I am in room "ABCD2345" as "Ana"
    And this device can still open room "ABCD2345" as narrator "Rui"

  Scenario Outline: A User ID that no longer works
    Given <what happened>
    When I enter that User ID for room "ABCD2345"
    Then I see "This key is no longer valid." with a "Join as a new character" button
    And no new character is created in room "ABCD2345"
    And this device does not keep that User ID

    Examples:
      | what happened                                                     |
      | a new User ID was created for "Ana" after I wrote mine down       |
      | the User ID I wrote down was already used to recover "Ana"        |
      | the narrator revoked the access of "Ana"                          |
      | the narrator deleted character "Ana"                              |
      | I made up a well-formed User ID for room "ABCD2345"               |
      | narrator "Rui" created a new User ID after writing his down       |

  Scenario Outline: The User ID saved on this device stops working
    Given this device played "Ana" and then <what happened>
    When I open room "ABCD2345" on this device
    Then I see "This key is no longer valid." with a "Join as a new character" button
    And no new character is created until I press it

    Examples:
      | what happened                                                   |
      | the narrator revoked her access                                 |
      | a new User ID for "Ana" was made on another device              |
      | "Ana" was recovered with her User ID on another device          |
      | the narrator deleted her character while this device was closed |

  Scenario: Joining as a new character after a User ID stopped working
    Given I see "This key is no longer valid." with a "Join as a new character" button for room "ABCD2345"
    When I press "Join as a new character" with the name "Ana"
    Then I am not asked whether to join as a new character
    And a new character "Ana" with an empty sheet joins room "ABCD2345"
    And I see the "Your recovery key" screen with a new User ID

  Scenario: A narrator whose User ID stopped working sees the same text
    Given this device was narrator "Rui" and "Rui" created a new User ID on another device
    When I open room "ABCD2345" on this device as narrator
    Then I see "This key is no longer valid." with a "Join as a new character" button
    When I press "Join as a new character" without a narrator link
    Then I see "To join as narrator, use the narrator link another narrator of this room made."
    And no new narrator is created

  Scenario: A narrator who lost their User ID comes back through a narrator link
    Given narrator "Bia" lost her phone and did not write down her User ID
    When "Bia" opens a new narrator link of room "ABCD2345" made by "Rui"
    Then "Bia" joins room "ABCD2345" as a new narrator
    And her old narrator entry is still listed in the room

  Scenario: A player's User ID never makes someone a narrator
    Given a phone that has never opened the app
    When I choose "Narrator" on the home screen and enter the User ID of "Ana" for room "ABCD2345"
    Then "I am" switches to "Player"
    And I am in room "ABCD2345" as player "Ana"
    And no narrator is created
    And "Ana" stays a player

  Scenario: The room no longer exists
    Given room "ABCD2345" was deleted for being inactive
    When I enter the User ID of "Ana" for room "ABCD2345"
    Then I see "Room not found. Check the code."

  Scenario: Guessing User IDs is blocked
    Given someone entered many wrong but well-formed User IDs for room "ABCD2345" from the same network in a short time
    When they enter another wrong User ID from that network
    Then they see "Too many actions. Wait a moment."
    And they are not told whether room "ABCD2345" exists
    And after a while their attempts are accepted again

  Scenario: A blocked network cannot join as a new character for a while
    Given someone entered many wrong User IDs from the café Wi-Fi in a short time
    When someone on the café Wi-Fi joins room "ABCD2345" as a new player named "Caio"
    Then they see "Too many actions. Wait a moment."
    And no new character is created

  Scenario Outline: A real User ID still works from a network blocked for wrong IDs
    Given someone entered many wrong User IDs from the café Wi-Fi in a short time
    And I am on the café Wi-Fi
    When I <action>
    Then I am in room "ABCD2345" as "<name>"

    Examples:
      | action                                                         | name |
      | open room "ABCD2345" on my phone that already plays "Ana"      | Ana  |
      | enter the User ID of "Ana" for room "ABCD2345" on a new phone  | Ana  |
      | open room "ABCD2345" on my tablet as narrator "Rui"            | Rui  |

  Scenario: An old recovery link fills the home screen
    Given a QR code of the key of "Ana" printed before User IDs existed
    When I scan it on a phone that has never opened the app
    Then the home screen opens with room code "ABCD2345" and the key of "Ana" in the "User ID" field
    And I am not in the room yet
    And the key is no longer visible in the address bar

  Scenario: Joining from an old recovery link recovers once
    Given I scanned the old printed QR code of "Ana" and the home screen shows room code "ABCD2345" and her key
    When I press "Join"
    Then I am in room "ABCD2345" as "Ana"
    And I see the "Your recovery key" screen with a new User ID
    And it says "This is a new User ID. Your old one no longer works."
    And scanning the old printed QR code again and pressing "Join" shows "This key is no longer valid."

  Scenario: An old recovery link to a key that no longer works
    Given the key of "Ana" was replaced after her QR code was printed
    When I scan the old printed QR code and press "Join"
    Then I see "This key is no longer valid." with a "Join as a new character" button
    And no new character is created in room "ABCD2345"

  Scenario: A stale tab never forgets the User ID of the character this device plays now
    Given this phone had "Bruno" open in a tab that stayed open
    And in another tab I switched this phone to "Ana" with her User ID
    When the narrator deletes character "Bruno"
    Then the old tab shows "The narrator removed you from the room."
    And when I open room "ABCD2345" on this phone later, I am "Ana"

  Scenario: Unsent sheet changes of one character are never sent as another character's sheet
    Given this phone had "Bruno" open in a tab that lost its connection
    And I changed the notes of "Bruno" in that tab to "Owes Rui a favour" while it was offline
    And in another tab I switched this phone to "Ana" with her User ID
    When the old tab gets its connection back
    Then the notes of "Ana" in the room do not say "Owes Rui a favour"
    And every device that shows "Ana" keeps her sheet as it was
