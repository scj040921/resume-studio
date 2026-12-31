using Microsoft.UI.Xaml.Controls;
using ResumeStudio.Services;
using System.Text.Json;

namespace ResumeStudio;

public sealed partial class MainWindow
{
    private string? flowJob;
    private bool flowBoard;
    private Func<Task>? refreshFlow;
    private async Task OpenFlow(string? jobId=null,bool board=false)
    {
        flowJob=jobId;flowBoard=board;
        try{await Navigate("flow");}
        finally{flowJob=null;flowBoard=false;}
    }
    private Task ReloadFlow()=>refreshFlow?.Invoke()??Task.CompletedTask;
    private async Task ShowJobFlow()
    {
        Heading("求职助手","从收藏中优选岗位，核对简历并跟进投递。");
        int generation=navigationRevision;
        var focusJob=flowJob;var board=flowBoard;
        var jobs=api.Get<List<Job>>("favorites");
        var resumes=api.Get<List<Resume>>("resumes");
        var apps=api.Get<List<ApplicationRecord>>("applications");
        await Task.WhenAll(jobs,resumes,apps);
        if(!PageIsCurrent("flow",generation))return;
        var web=new WebView2 { DefaultBackgroundColor=Windows.UI.Color.FromArgb(0,0,0,0) };
        body.Children.Add(web);
        web.Unloaded+=(_,_)=>web.Close();
        await InitializeWeb(web);
        if(!PageIsCurrent("flow",generation))return;
        var core=web.CoreWebView2!;
        void Publish(bool refresh){

                // Only expose fields used by the local UI. Exclude photos, contacts and snapshots.
                core.PostWebMessageAsJson(JsonSerializer.Serialize(new {
                    dark=darkStyle,motionEnabled=Animate,focusJob,board,refresh,desktop=true,
                    resumes=resumes.Result.Select(r=>new {r.Id,r.Title,profile=new {r.Profile.Name,r.Profile.Summary},sections=r.Sections.Where(s=>s.Visible).Select(s=>new {s.Title,s.Content})}),
                    favorites=jobs.Result.Select(j=>new {j.Id,j.Title,j.Company,j.Salary,j.Location,j.Source,j.Description,j.Tags,j.Url,j.CanonicalUrl}),
                    applications=apps.Result.Select(a=>new {a.Id,a.JobId,a.Title,a.Company,a.Url,a.Status,a.DeadlineAt,a.ResumeTitle,a.EventKind,a.DueAt,a.ReminderDone})
                },BackendClient.Json));
        }
        async Task Reload(){
            jobs=api.Get<List<Job>>("favorites");
            apps=api.Get<List<ApplicationRecord>>("applications");
            resumes=api.Get<List<Resume>>("resumes");
            await Task.WhenAll(jobs,resumes,apps);
            if(PageIsCurrent("flow",generation))Publish(true);
        }
        refreshFlow=Reload;
        web.Unloaded+=(_,_)=>{if(refreshFlow==Reload)refreshFlow=null;};
        core.WebMessageReceived+=async (_,message)=>{
            if(message.Source!="about:blank"||!PageIsCurrent("flow",generation))return;
            using var json=JsonDocument.Parse(message.WebMessageAsJson);
            var root=json.RootElement;
            string? action=root.GetProperty("action").GetString();
            string? id=root.TryGetProperty("id",out var key)?key.GetString():null;
            string? selected=root.TryGetProperty("resumeId",out var pick)?pick.GetString():null;
            if(action=="ready"){Publish(false);return;}
            await Run(async ()=>{
                if(action is "favorites" or "applications" or "jobs" or "templates")await Navigate(action);
                else if(action is "application" or "agenda"&&apps.Result.FirstOrDefault(a=>a.Id==id) is {} app){
                    if(action=="agenda")await OpenApplicationSchedule(app);
                    else await EditApplication(app,"flow",selected);
                }
                else if(jobs.Result.FirstOrDefault(j=>j.Id==id) is {} job)
                {
                    if(action=="record")await EditJobApplication(job,selected);
                    if(action=="tailor")await FitJob(job,selected);
                    if(action=="favorite")await EditFavorite(job,false);
                }
            });
        };
        web.NavigateToString(await File.ReadAllTextAsync(Path.Combine(AppContext.BaseDirectory,"Assets","Miuix","index.html")));
    }
}
