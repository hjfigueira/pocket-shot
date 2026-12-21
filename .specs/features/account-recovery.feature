Feature: Recover a character with a User ID
  As anyone in a room, player or narrator
  I want to type my User ID on any device
  So that I come back as myself in every room whose code I know, instead of starting over

  "Entering a User ID for a room" means typing the room code and the ID on the home screen and pressing "Join".
  Entering a User ID that has a character in the room opens the room as that character,
  with its role and the name stored in the room. Coming back never counts against the room's player or
  narrator limit and is never slowed down by the join limits.
  Recovering never uses the ID up and never makes a new one: every device that holds the ID keeps working.
  A copy is cut off only by its owner's "Change my User ID", or in one room by a narrator's "Revoke access".
  Once a typed User ID opens an existing character, it becomes this device's User ID for every room,
  so each further room needs only its code. Recent rooms start empty on a new device.
  A typed User ID that has no character in the room joins it as a new character without a sheet; the device
  then keeps its previous User ID and the room says "Your character in this room was not found."
  ("Seu personagem nesta sala não foi encontrado."), with "Use my previous ID" ("Usar meu ID anterior")
  when the device had one.
  The app makes no recovery links. An old recovery link (a printed QR code from before User IDs) only fills
  the home screen; the user still presses "Join".
  Anyone with the room code can still join as a new character.

  Background:
    Given a room "ABCD2345" with narrator "Rui"
    And a player character "Ana" with a filled sheet
    And I wrote down the User ID of "Ana"

  Scenario: Recovering on a new device
    Given a phone that has never opened the app
    When I enter the User ID of "Ana" for room "ABCD2345"
    Then I am in room "ABCD2345" as "Ana"
    And I see the sheet of "Ana" as it was
    And I do not see the "Your User ID" screen
    And when I open room "ABCD2345" on this phone later, I am "Ana" again without typing

  Scenario: After recovering, further rooms need only their code
    Given "Ana" also plays in room "WXYZ6789"
    And a phone that has never opened the app
    And I entered the User ID of "Ana" for room "ABCD2345"
    When I go back home, type the room code "WXYZ6789" and press "Join" without touching the "User ID" field
    Then I am in room "WXYZ6789" as "Ana" with her sheet there

  Scenario: Recent rooms start empty on a new device
    Given "Ana" also plays in room "WXYZ6789"
    And a phone that has never opened the app
    When I enter the User ID of "Ana" for room "ABCD2345"
    And I go back home
    Then Recent rooms shows room "ABCD2345" only

  Scenario: Recovering never uses the User ID up
    Given "Ana" is open on my phone
    When I enter the User ID of "Ana" for room "ABCD2345" on my tablet
    Then my tablet is in room "ABCD2345" as "Ana"
    And my phone stays in the room as "Ana"
    And the User ID I wrote down still works
    And I do not see a new User ID

  Scenario: A copied User ID plays next to its owner
    Given "Ana" is open on my phone
    And someone else has a copy of the User ID of "Ana"
    When they enter it for room "ABCD2345" on their device
    Then they are in room "ABCD2345" as "Ana"
    And my phone stays in the room as "Ana"
    And narrator "Rui" sees "Online: 2 connections" for "Ana"

  Scenario: The owner cuts off a copied User ID
    Given someone entered a copy of the User ID of "Ana" and is in room "ABCD2345" as "Ana"
    When I choose "Change my User ID" on my phone and confirm
    Then the other device leaves the room with "Your User ID was changed on another device. Type the new one to continue."
    And I stay in the room as "Ana" with the new User ID

  Scenario: Entering my own User ID on the device that already holds it changes nothing
    Given "Ana" is open on my phone with the User ID I wrote down
    When I enter that same User ID for room "ABCD2345" on the same phone
    Then I am in room "ABCD2345" as "Ana"
    And I do not see the "Your User ID" screen
    And the User ID I wrote down still works
    And my other tabs of "Ana" on this phone stay in the room

  Scenario: Recovering after clearing the app data
    Given I played "Ana" on this device and then cleared the app data
    When I enter the User ID of "Ana" for room "ABCD2345"
    Then I am in room "ABCD2345" as "Ana" with her sheet

  Scenario: Recovering as a narrator who is not the room's creator
    Given narrator "Bia" of room "ABCD2345" wrote down her User ID
    And "Bia" is not the room's creator
    And "Bia" lost her phone
    When "Bia" enters her User ID for room "ABCD2345" on a new phone
    Then "Bia" is in room "ABCD2345" as narrator without a narrator link
    And "Bia" sees every player's sheet
    And the User ID "Bia" wrote down still works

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

  Scenario: Typing another person's User ID switches who this device is
    Given this device plays "Bruno" in room "ABCD2345"
    When I replace the User ID in the home screen field with the User ID of "Ana" and press "Join"
    Then I am not asked anything
    And I am in room "ABCD2345" as "Ana"
    And I see the sheet of "Ana" as it is in the room, not the sheet of "Bruno"
    And "Bruno" still exists in the room
    And when I open the home page later, the "User ID" field shows the User ID of "Ana"

  Scenario: After switching, Recent rooms join with the new User ID
    Given this device plays "Bruno" in rooms "ABCD2345" and "WXYZ6789"
    And "Ana" plays only in room "ABCD2345"
    And I switched this device to the User ID of "Ana" in room "ABCD2345"
    When I open room "WXYZ6789" from Recent rooms
    Then a new character without a sheet joins room "WXYZ6789"
    And I see "Your character in this room was not found." next to the "Create my character sheet" button
    And "Bruno" still exists in room "WXYZ6789"

  Scenario: A wrong but well-formed User ID does not replace this device's User ID
    Given this device plays "Bruno" in room "ABCD2345"
    When I type a well-formed User ID that belongs to nobody in room "ABCD2345" and press "Join"
    Then a new character without a sheet joins room "ABCD2345"
    And I see "Your character in this room was not found." with the button "Use my previous ID"
    And when I open the home page later, the "User ID" field shows the User ID of "Bruno"
    And when I open room "ABCD2345" from Recent rooms later, I am "Bruno"

  Scenario: Going back to my previous User ID
    Given this device plays "Bruno" in room "ABCD2345"
    And I typed a wrong User ID for room "ABCD2345" and see "Your character in this room was not found."
    When I press "Use my previous ID"
    Then I am in room "ABCD2345" as "Bruno" with his sheet
    And the new character made by the wrong User ID stays in the room until a narrator deletes it

  Scenario: Losing the connection after a wrong User ID keeps this device's User ID
    Given I typed a wrong User ID for room "ABCD2345" and see "Your character in this room was not found."
    When my connection drops and comes back
    Then this device still keeps its previous User ID
    And "Use my previous ID" still brings me back

  Scenario: A wrong User ID on a device that has none yet
    Given a phone that has never opened the app
    When I type a well-formed User ID that belongs to nobody in room "ABCD2345" and press "Join" as "Ana"
    Then a new character "Ana" without a sheet joins room "ABCD2345"
    And I see "Your character in this room was not found."
    And I do not see "Use my previous ID"
    And when I open the home page later, the "User ID" field does not show the User ID I typed

  Scenario: The not-found notice in Portuguese
    Given the app language is Portuguese
    And this device plays "Bruno" in room "ABCD2345"
    When I type a well-formed User ID that belongs to nobody in room "ABCD2345" and press "Entrar"
    Then I see "Seu personagem nesta sala não foi encontrado." with the button "Usar meu ID anterior"

  Scenario: A device holds one User ID at a time
    Given this device is narrator "Rui" in room "ABCD2345"
    When I choose "Player" on the home screen, leave the "User ID" field as it is and press "Join"
    Then I am in room "ABCD2345" as narrator "Rui"
    And no player is created
    And to be a player of room "ABCD2345" too I need another browser or device

  Scenario: A player's User ID never makes someone a narrator
    Given a phone that has never opened the app
    When I choose "Narrator" on the home screen and enter the User ID of "Ana" for room "ABCD2345"
    Then "I am" switches to "Player"
    And I am in room "ABCD2345" as player "Ana"
    And no narrator is created
    And "Ana" stays a player

  Scenario: A narrator whose User ID the room does not know needs a narrator link
    Given a phone that has never opened the app
    When I choose "Narrator" and enter a well-formed User ID that belongs to nobody in room "ABCD2345"
    Then I see "To join as narrator, use the narrator link another narrator of this room made."
    And no narrator is created

  Scenario: A narrator who lost their User ID comes back through a narrator link
    Given narrator "Bia" lost her phone and did not write down her User ID
    When "Bia" opens a new narrator link of room "ABCD2345" made by "Rui" on a new phone
    Then "Bia" joins room "ABCD2345" as a new narrator
    And her old narrator entry is still listed in the room

  Scenario: A character whose access was removed cannot be recovered
    Given the narrator removed the access of "Ana"
    When I enter the User ID of "Ana" for room "ABCD2345" on a new phone
    Then I see "The narrator removed your access to this room."
    And no new character is created in room "ABCD2345"
    And the phone does not keep that User ID

  Scenario: The removed-access message in Portuguese
    Given the app language is Portuguese
    And the narrator removed the access of "Ana"
    When I enter the User ID of "Ana" for room "ABCD2345"
    Then I see "O narrador removeu seu acesso a esta sala."

  Scenario: A User ID that was changed afterwards
    Given "Ana" changed her User ID after I wrote mine down
    When I enter the User ID I wrote down for room "ABCD2345" on a new phone
    Then a new character without a sheet joins room "ABCD2345"
    And I see "Your character in this room was not found."
    And "Ana" and her sheet stay in the room

  Scenario: The room no longer exists
    Given room "ABCD2345" was deleted for being inactive
    When I enter the User ID of "Ana" for room "ABCD2345"
    Then I see "Room not found. Check the code."

  Scenario: Trying many User IDs is slowed down like joining as new
    Given someone joined room "ABCD2345" with many different User IDs from the same network in a short time
    When they enter another User ID that the room does not know from that network
    Then they see "Too many actions. Wait a moment."
    And no new character is created
    And after a while their attempts are accepted again

  Scenario: A blocked network cannot join as a new character for a while
    Given someone entered many old keys that no longer work from the café Wi-Fi in a short time
    When someone on the café Wi-Fi joins room "ABCD2345" as a new player named "Caio"
    Then they see "Too many actions. Wait a moment."
    And no new character is created

  Scenario Outline: A User ID with a character still works from a blocked network
    Given the café Wi-Fi is blocked for too many joins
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

  Scenario: Joining from an old recovery link moves that room to this device's User ID
    Given I scanned the old printed QR code of "Ana" and the home screen shows room code "ABCD2345" and her key
    When I press "Join"
    Then I am in room "ABCD2345" as "Ana" with her sheet
    And I see the "Your User ID" screen with this device's User ID
    And it says "Your User ID is now the same in every room. Write it down. The IDs you wrote down for single rooms stop working as each room moves."
    And scanning the old printed QR code again and pressing "Join" shows "This key is no longer valid."

  Scenario: An old recovery link to a key that no longer works
    Given the key of "Ana" was replaced after her QR code was printed
    When I scan the old printed QR code and press "Join"
    Then I see "This key is no longer valid."
    And no new character is created in room "ABCD2345"

  Scenario: A stale tab never takes over the User ID of the person this device is now
    Given this phone had "Bruno" open in a tab that stayed open
    And in another tab I switched this phone to the User ID of "Ana"
    When the narrator deletes character "Bruno"
    Then the old tab shows "The narrator removed you from the room."
    And when I open room "ABCD2345" on this phone later, I am "Ana"

  Scenario: Unsent sheet changes of one character are never sent as another character's sheet
    Given this phone had "Bruno" open in a tab that lost its connection
    And I changed the notes of "Bruno" in that tab to "Owes Rui a favour" while it was offline
    And in another tab I switched this phone to the User ID of "Ana"
    When the old tab gets its connection back
    Then the notes of "Ana" in the room do not say "Owes Rui a favour"
    And every device that shows "Ana" keeps her sheet as it was
