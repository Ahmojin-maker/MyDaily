Pod::Spec.new do |s|
  s.name = 'MyDailyAppearance'
  s.version = '1.0.0'
  s.summary = 'Bundled alternate Home Screen icons for MyDaily'
  s.description = s.summary
  s.license = { :type => 'MIT' }
  s.author = 'MyDaily'
  s.homepage = 'https://github.com/Ahmojin-maker/MyDaily'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { :git => 'https://github.com/Ahmojin-maker/MyDaily.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  # UIKit resolves alternate icon filenames from the app's main bundle.
  s.resources = 'Resources/*.png'
end
