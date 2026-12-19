Feature: QR code of the app on the home page
  As someone with Pocket Shot open
  I want to show a QR code of the app
  So that people at the table can open it on their phones without typing the address

  Scenario: The QR code is hidden at first
    When I open the home page
    Then I see a "Show app QR" button
    And no QR code is shown

  Scenario: Showing the QR code
    Given I am on the home page
    When I choose "Show app QR"
    Then I see a QR code of the app's address
    And I see the address written below it
    And the button now reads "Hide QR"

  Scenario: Scanning it opens the home page
    Given the app QR code is shown
    When someone scans it
    Then the home page opens on their device
    And it does not join any room

  Scenario: Hiding the QR code
    Given the app QR code is shown
    When I choose "Hide QR"
    Then the QR code is hidden

  Scenario: Changing language keeps the QR code open
    Given the app QR code is shown
    When I switch the language
    Then the QR code is still shown
