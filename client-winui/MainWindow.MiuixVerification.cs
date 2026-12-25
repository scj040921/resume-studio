using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation.Peers;
using Microsoft.UI.Xaml.Automation.Provider;
using Microsoft.UI.Xaml.Controls;
using ResumeStudio.Services;

namespace ResumeStudio;

public sealed partial class MainWindow
{
    // Runs only under --navigation-test in its own backend data directory.
    private async Task VerifyMiuixPages(string output,Action<bool,string> check)
    {
        preferences.InterfaceStyle="haru";
        preferences.Theme="light";
        BuildShell();
        var resume=await api.Save("resumes",new Resume {Title="嵌入式研发简历",Profile=new Profile{Name="示例用户",Role="嵌入式软件工程师"},Sections=[new ResumeSection{Title="项目经历",Content="使用 C++ 和 Linux 完成设备驱动测试。"}]});
        var job=await api.Save("favorites",new Job {Id=Guid.NewGuid().ToString(),Company="示例科技",Title="嵌入式开发工程师",Location="深圳",Description="熟悉 C++、Linux、Python",Url="https://example.org/jobs/firmware"});
        var application=await api.Save("applications",new ApplicationRecord {JobId=job.Id,Title=job.Title,Company=job.Company,Url=job.Url,Status="面试中"});
        var schedule=await api.Save("schedule",new ScheduleItem {Title="技术面试",ApplicationId=application.Id,Kind="面试",StartAt=DateTimeOffset.Now.AddDays(1).ToString("O")});
        foreach(string type in new[]{"interview","exam"}){
            var deck=await api.Save("interviews",new InterviewDeck {StudyType=type,Title=type=="exam"?"驱动开发笔试":"Linux 面试题",Questions=[new InterviewQuestion{Title="如何排查设备中断丢失？",Answer="检查中断使能、触发方式与状态寄存器。"},new InterviewQuestion{Title="什么是互斥锁？",Answer="用于保护共享资源。"}]});
            if(type=="exam")examDeckId=deck.Id;else interviewDeckId=deck.Id;
        }
        async Task InspectDialog(Task pending,string title,string file)
        {
            var dialog=await FeatureDialog(title);
            try{
                await Task.Delay(300);
                check(dialog.ActualWidth>0 && dialog.ActualHeight>0,title+" is visible");
                await SaveNativePreview(Path.Combine(output,"page-"+file+".png"),dialog);
            }finally{dialog.Hide();}
            await pending;
        }
        foreach(var page in new[]{"home","templates","resumes","jobs","sources","favorites","applications","schedule","interviews","exams","settings","about","flow"}){
            await Navigate(page);await Task.Delay(350);body.UpdateLayout();
            check(currentPage==page&&body.Children.Count>0&&body.ActualWidth>0 && body.ActualHeight>0,page+" renders in the glass shell");
            if(page=="flow"){
                var core=body.Children.OfType<WebView2>().Single().CoreWebView2!;
                for(int i=0;i<50&&await core.ExecuteScriptAsync("!!document.querySelector('.flow strong')")!="true";i++)await Task.Delay(100);
                await core.ExecuteScriptAsync("Array.from(document.querySelectorAll('.flow button')).find(b=>b.textContent==='查看对照')?.click()");
                await Task.Delay(250);
                check(await core.ExecuteScriptAsync("!!document.querySelector('.flow textarea')")=="true","job evidence opens an editable greeting");
                using var buffer=new Windows.Storage.Streams.InMemoryRandomAccessStream();
                await core.CapturePreviewAsync(Microsoft.Web.WebView2.Core.CoreWebView2CapturePreviewImageFormat.Png,buffer);
                buffer.Seek(0);
                using var file=File.Create(Path.Combine(output,"page-flow.png"));
                await buffer.AsStreamForRead().CopyToAsync(file);
                continue;
            }
            await SaveNativePreview(Path.Combine(output,"page-"+page+".png"));
            if(page=="templates"){
                var combo=InteractionElement<ComboBox>(body,c=>c.Items.Count==5)!;
                combo.IsDropDownOpen=true;await Task.Delay(250);
                check(combo.IsDropDownOpen,"template category popup opens");
                combo.SelectedIndex=3;combo.IsDropDownOpen=false;
                check(templateCategory=="嵌入式开发","template category filters");
                combo.SelectedIndex=0;
            }
            if(page=="resumes"||page=="jobs"||page=="favorites"){
                var search=InteractionElement<TextBox>(body,c=>c.IsEnabled)!;
                search.Text="嵌入式";await Task.Delay(150);
                check(search.Text=="嵌入式",page+" accepts search input");
                search.Text="";
            }
            if(page=="sources")await InspectDialog(EditCompanySource(new CompanySource()),"配置公司招聘官网","company");
            if(page=="favorites")await InspectDialog(EditFavorite(job,false),"编辑收藏","favorite");
            if(page=="applications")await InspectDialog(EditApplication(application),"更新投递记录","application");
            if(page=="schedule")await InspectDialog(EditSchedule(schedule),"编辑日程","event");
            if(page=="interviews"||page=="exams"){
                var next=FeatureButton(body,"下一题 →")??throw new Exception(page+" missing next");
                check(next.IsEnabled,page+" can advance");
                ((IInvokeProvider)new ButtonAutomationPeer(next).GetPattern(PatternInterface.Invoke)).Invoke();
                await Task.Delay(300);
                check(InteractionElement<TextBlock>(body,t=>t.Text.Contains("互斥锁"))!=null,page+" opens the next question");
            }
            if(page=="settings"){
                var toggle=InteractionElement<ToggleSwitch>(body,t=>t.Header?.ToString()=="实时预览")!;
                var initial=toggle.IsOn;
                toggle.IsOn=!initial;await Task.Delay(250);
                check(preferences.LivePreview!=initial,"settings toggle applies");
                toggle.IsOn=initial;await Task.Delay(250);
            }
            if(page=="about"){
                var scroll=body.Children.OfType<ScrollViewer>().First();
                scroll.ChangeView(null,scroll.ScrollableHeight,null,true);await Task.Delay(150);
                check(scroll.ScrollableHeight==0||scroll.VerticalOffset>0,"help scrolls to last section");
            }
        }
        await Navigate("resumes");
        await OpenRecentResume(resume);
        await WaitForPreview();
        check(currentPage=="editor"&&preview?.CoreWebView2!=null,"editor opens its live preview");
    }
}
