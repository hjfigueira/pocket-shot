Feature: Recover a character with a key
  As anyone in a room, player or narrator
  I want to scan my recovery key on any device
  So that I come back as myself instead of starting over

  Background:
    Given a room "ABCD2345" with a narrator
    And a player character "Ana" with a filled sheet
    And I hold the current recovery key of "Ana"

  Scenario: Recovering on a new device
    Given a device that has never opened the app
    When I scan the recovery key of "Ana"
    Then I am in room "ABCD2345" as "Ana"
    And I see the sheet of "Ana" as it was
    And this device keeps the key for next time
    And the key is no longer visible in the address bar

  Scenario: Recovering after clearing the app data
    Given I played "Ana" on this device and then cleared the app data
    When I scan the recovery key of "Ana"
    Then I am in room "ABCD2345" as "Ana"

  Scenario: Recovering as a narrator
    Given narrator "Rui" of room "ABCD2345" printed their recovery key
    And "Rui" lost their phone
    When "Rui" scans their recovery key on a new phone
    Then "Rui" is in room "ABCD2345" as narrator
    And "Rui" can do everything a narrator can

  Scenario: The same key works on several devices
    Given "Ana" is open on my phone
    When I scan the recovery key of "Ana" on my tablet
    Then "Ana" is open on both devices
    And edits on one device show on the other

  Scenario: The device already is someone else in that room
    Given this device plays character "Bruno" in room "ABCD2345"
    When I scan the recovery key of "Ana"
    Then I am asked whether to switch from "Bruno" to "Ana"
    When I choose to switch
    Then I am in room "ABCD2345" as "Ana"
    And "Bruno" still exists in the room

  Scenario: Declining to switch
    Given this device plays character "Bruno" in room "ABCD2345"
    When I scan the recovery key of "Ana"
    And I choose not to switch
    Then I stay as "Bruno"

  Scenario: An old key after a new one was created
    Given a new key was created for "Ana"
    When I scan the old key of "Ana"
    Then I see "This key is no longer valid; ask your narrator for a new one"
    And no new character is created

  Scenario: A revoked key
    Given the narrator revoked the access of "Ana"
    When I scan the recovery key of "Ana"
    Then I see "This key is no longer valid; ask your narrator for a new one"
    And no new character is created

  Scenario: A key that does not exist
    When I open room "ABCD2345" with a made-up key
    Then I see "This key is no longer valid; ask your narrator for a new one"
    And no new character is created

  Scenario: The character was deleted
    Given the narrator deleted character "Ana"
    When I scan the recovery key of "Ana"
    Then I see "This key is no longer valid; ask your narrator for a new one"

  Scenario: The room no longer exists
    Given room "ABCD2345" was deleted for being inactive
    When I scan the recovery key of "Ana"
    Then I see that the room does not exist

  Scenario: Guessing keys is blocked
    When someone tries many wrong keys in a short time
    Then further attempts from them are refused for a while
