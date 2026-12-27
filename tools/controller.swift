// The computer's end of MJ Link on a Mac, used by src/device/controller.ts. It says what tools/controller.py says on Linux.
import CoreBluetooth
import Foundation

let service = CBUUID(string: "6d6a0001-6c69-4e6b-8000-00805f9b34fb")
let input = CBUUID(string: "6d6a0002-6c69-4e6b-8000-00805f9b34fb")
let screenEvent: UInt8 = 0
let connectBackWithinSeconds = 5.0

func say(_ what: [String: String]) {
    let line = try! JSONSerialization.data(withJSONObject: what)
    FileHandle.standardOutput.write(line + Data("\n".utf8))
}

func fail(_ why: String) -> Never {
    say(["news": "failed", "why": why])
    exit(1)
}

final class Computer: NSObject, CBPeripheralManagerDelegate, CBCentralManagerDelegate {
    var finder: CBCentralManager!
    var radio: CBPeripheralManager!
    var offered = false
    var toldToReopen = false
    // macOS tells an accessory nothing when a watch leaves. It does tell a program that has connected to the watch.
    var watch: CBPeripheral?

    func start() { finder = CBCentralManager(delegate: self, queue: .main) }

    func centralManagerDidUpdateState(_: CBCentralManager) {
        switch finder.state {
        case .poweredOn:
            if radio == nil { radio = CBPeripheralManager(delegate: self, queue: .main) }
        case .unauthorized: fail("macOS doesn't let this app use Bluetooth. Allow the app you started mj from in System Settings > Privacy & Security > Bluetooth")
        case .unsupported: fail("This Mac has no Bluetooth that a watch can connect to")
        case .poweredOff:
            if !offered { fail("Bluetooth is off. Turn it on in System Settings > Bluetooth") }
            lost()
            say(["news": "unreadable", "why": "Bluetooth is off. Turn it on, and MJ Link can connect again"])
        default: lost()
        }
    }

    func connected(_ from: CBPeripheral) {
        watch = from
        toldToReopen = false
        radio.stopAdvertising()
        say(["news": "connected"])
        say(["news": "slow", "why": "mj has no way yet to get a fast link on a Mac"])
        finder.connect(from)
        DispatchQueue.main.asyncAfter(deadline: .now() + connectBackWithinSeconds) { [self] in
            if watch === from && from.state != .connected { lost() }
        }
    }

    func lost() {
        guard let gone = watch else { return }
        watch = nil
        say(["news": "lost"])
        guard finder.state == .poweredOn, radio.state == .poweredOn else { return }
        finder.cancelPeripheralConnection(gone)
        announce()
    }

    func centralManager(_: CBCentralManager, didFailToConnect who: CBPeripheral, error _: Error?) { if who === watch { lost() } }
    func centralManager(_: CBCentralManager, didDisconnectPeripheral who: CBPeripheral, error _: Error?) { if who === watch { lost() } }

    func peripheralManagerDidUpdateState(_: CBPeripheralManager) {
        guard radio.state == .poweredOn else { return }
        let entry = CBMutableCharacteristic(type: input, properties: [.write, .writeWithoutResponse], value: nil, permissions: .writeable)
        let link = CBMutableService(type: service, primary: true)
        link.characteristics = [entry]
        radio.removeAllServices()
        radio.add(link)
    }

    func peripheralManager(_: CBPeripheralManager, didAdd _: CBService, error: Error?) {
        if let error { fail("Bluetooth refused to offer mj's service: \(error.localizedDescription)") }
        announce()
    }

    func announce() {
        if radio.isAdvertising { radio.stopAdvertising() }
        radio.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [service], CBAdvertisementDataLocalNameKey: "mj"])
    }

    func peripheralManagerDidStartAdvertising(_: CBPeripheralManager, error: Error?) {
        if let error { fail("Bluetooth refused to announce mj: \(error.localizedDescription)") }
        if !offered { say(["news": "ready"]) }
        offered = true
    }

    func peripheralManager(_: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
        radio.respond(to: requests[0], withResult: .success)
        for request in requests {
            guard let packet = request.value else { continue }
            let from = request.central.identifier
            if watch == nil { claim(from, with: packet) }
            if from == watch?.identifier { say(["packet": packet.map { String(format: "%02x", $0) }.joined()]) }
        }
    }

    // MJ Link says how big its screen is only when it connects, and its touches mean nothing without that.
    func claim(_ from: UUID, with packet: Data) {
        if packet.count > 1, packet[packet.startIndex + 1] == screenEvent, let found = finder.retrievePeripherals(withIdentifiers: [from]).first {
            connected(found)
        } else if !toldToReopen {
            toldToReopen = true
            say(["news": "unreadable", "why": "A watch is connected, but mj missed the start. Close MJ Link and open it again"])
        }
    }
}

let computer = Computer()
FileHandle.standardInput.readabilityHandler = { if $0.availableData.isEmpty { exit(0) } }
computer.start()
RunLoop.main.run()
