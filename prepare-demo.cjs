const C=require('./dist/core.js');
const fs=require('node:fs');
const path=require('node:path');
const samplePath=path.join(__dirname,'SSM-sample-project.dtt');
const sample=C.decodeProjectFile(fs.readFileSync(samplePath,'utf8'));
fs.writeFileSync(path.join(__dirname,'dist','demo.js'),'// Generated from SSM-sample-project.dtt.\nwindow.TTExample = '+JSON.stringify(sample)+';\n');
console.log(`Prepared sample with ${sample.subjects.length} subjects and ${sample.teachers.length} teachers.`);
