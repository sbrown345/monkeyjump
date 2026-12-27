// The computer's end of MJ Link on a Mac, used by src/device/controller.ts. It says what tools/controller.py says on Linux.
import CoreBluetooth
import Foundation

let service = CBUUID(string: "6d6a0001-6c69-4e6b-8000-00805f9b34fb")
let input = CBUUID(string: "6d6a0002-6c69-4e6b-8000-00805f9b34fb")

func say(_ what: [String: String]) {
    let line = try! JSONSerialization.data(withJSONObject: what)
    FileHandle.standardOutput.write(line + Data("\n".utf8))
}

func fail(_ why: String) -> Never {
    say(["news": "failed", "why": why])
    exit(1)
}

final class Computer: NSObject, CBPeripheralManagerDelegate, CBCentralManagerDelegate {
    var watch: UUID?
    // macOS tells an accessory nothing when a watch leaves. It does tell a program that has connected to the watch.
    var back: CBPeripheral?
    lazy var finder = CBCentralManager(delegate: self, queue: .main)

    func centralManagerDidUpdateState(_: CBCentralManager) {}

    func centralManager(_: CBCentralManager, didDisconnectPeripheral _: CBPeripheral, error _: Error?) {
        watch = nil
        back = nil
        say(["news": "lost"])
    }

    func connected(_ from: UUID) {
        watch = from
        say(["news": "connected"])
        back = finder.retrievePeripherals(withIdentifiers: [from]).first
        guard let back else { fail("macOS can't say when the watch disconnects, so a held button could stick") }
        finder.connect(back)
        say(["news": "slow", "why": "macOS can't ask the watch for a fast link"])
    }

    func peripheralManagerDidUpdateState(_ radio: CBPeripheralManager) {
        switch radio.state {
        case .poweredOn:
            let entry = CBMutableCharacteristic(type: input, properties: [.write, .writeWithoutResponse], value: nil, permissions: .writeable)
            let link = CBMutableService(type: service, primary: true)
            link.characteristics = [entry]
            radio.add(link)
        case .poweredOff: fail("Bluetooth is off. Turn it on in System Settings > Bluetooth")
        case .unauthorized: fail("macOS doesn't let this app use Bluetooth. Allow the app you started mj from in System Settings > Privacy & Security > Bluetooth")
        case .unsupported: fail("This Mac has no Bluetooth that a watch can connect to")
        default: break
        }
    }

    func peripheralManager(_ radio: CBPeripheralManager, didAdd _: CBService, error: Error?) {
        if let error { fail("Bluetooth refused to offer mj's service: \(error.localizedDescription)") }
        radio.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [service], CBAdvertisementDataLocalNameKey: "mj"])
    }

    func peripheralManagerDidStartAdvertising(_: CBPeripheralManager, error: Error?) {
        if let error { fail("Bluetooth refused to announce mj: \(error.localizedDescription)") }
        say(["news": "ready"])
    }

    func peripheralManager(_ radio: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
        radio.respond(to: requests[0], withResult: .success)
        for request in requests {
            let from = request.central.identifier
            if watch == nil { connected(from) }
            if from == watch, let packet = request.value {
                say(["packet": packet.map { String(format: "%02x", $0) }.joined()])
            }
        }
    }
}

let computer = Computer()
_ = computer.finder
let radio = CBPeripheralManager(delegate: computer, queue: .main)
FileHandle.standardInput.readabilityHandler = { if $0.availableData.isEmpty { exit(0) } }
RunLoop.main.run()
