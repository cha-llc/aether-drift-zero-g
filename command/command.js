const form=document.getElementById('beta-form');
form.addEventListener('submit',event=>{
  event.preventDefault();
  if(!form.reportValidity())return;
  const value=id=>document.getElementById(id).value.trim();
  const report={product:'Aether Drift: Zero-G',release:'Player Intelligence v1 development preview',device:value('device'),severity:value('severity'),title:value('title'),steps:value('steps'),createdAt:new Date().toISOString()};
  const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='aether-beta-report.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  document.getElementById('report-status').textContent='Local report created. Review the file, then share it through your authorized beta channel or issue tracker. Nothing was automatically uploaded.';
});
