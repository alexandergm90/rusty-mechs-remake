Pod::Spec.new do |s|
  s.name = 'RustyGameCenter'
  s.version = '1.0.0'
  s.summary = 'Game Center leaderboards, rival builds and StoreKit purchases for Rusty Mechs'
  s.author = 'Charged Games'
  s.license = { :type => 'Proprietary' }
  s.homepage = 'https://www.charged.games/'
  s.source = { :path => '.' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'GameKit', 'StoreKit'
  s.source_files = '**/*.swift'
end
